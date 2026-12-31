package com.pita.docmanager.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** The only class that talks to the Gemini API. AiService and AgentService both use it. */
@Component
public class GeminiClient {

    @Value("${gemini.api.key:}")
    private String apiKey;

    @Value("${gemini.model:gemini-3.8-flash}")
    private String model;

    /** Used when the main model is busy, too slow or over its limit. */
    @Value("${gemini.fallback-model:gemini-3.5-flash-lite}")
    private String fallbackModel;

    /** Until this time, go straight to the fallback model instead of waiting for the busy one every time. */
    private volatile long useFallbackUntil = 0;

    @Value("${gemini.base-url:https://generativelanguage.googleapis.com}")
    private String baseUrl;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    public boolean hasKey() {
        return apiKey != null && !apiKey.isBlank();
    }

    /** The model in use now. */
    public String model() {
        return System.currentTimeMillis() < useFallbackUntil ? fallbackModel : model;
    }

    /** Asks the main model. If it cannot answer, asks the fallback model. */
    public JsonNode generate(ObjectNode body) throws Exception {
        String current = model();
        try {
            return ask(current, body);
        } catch (BusyException | IOException e) {
            JsonNode answer = askFallback(body);
            useFallbackUntil = System.currentTimeMillis() + Duration.ofMinutes(5).toMillis();
            return answer;
        }
    }

    /** Tries the fallback model up to 3 times, with a short pause in between. */
    private JsonNode askFallback(ObjectNode body) throws Exception {
        for (int attempt = 1; ; attempt++) {
            try {
                return ask(fallbackModel, body);
            } catch (BusyException e) {
                if (attempt == 3) throw e;
                Thread.sleep(attempt * 2000L);
            }
        }
    }

    /** The AI server is busy or the free limit is used up. */
    private static class BusyException extends RuntimeException {
        BusyException(String message) {
            super(message);
        }
    }

    /** Sends one request and returns the "content" part of the AI's answer. */
    private JsonNode ask(String model, ObjectNode body) throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + "/v1beta/models/" + model + ":generateContent"))
                .timeout(Duration.ofSeconds(40))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", apiKey.trim())
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body), StandardCharsets.UTF_8))
                .build();

        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() == 429 || response.statusCode() >= 500) {
            throw new BusyException("HTTP " + response.statusCode() + ": " + response.body());
        }
        if (response.statusCode() != 200) {
            throw new RuntimeException("HTTP " + response.statusCode() + ": " + response.body());
        }
        JsonNode content = mapper.readTree(response.body()).path("candidates").path(0).path("content");
        if (!content.path("parts").isArray()) throw new RuntimeException("The AI returned an empty answer.");
        return content;
    }

    /** Joins the text parts of an answer. */
    public static String textOf(JsonNode content) {
        StringBuilder sb = new StringBuilder();
        for (JsonNode part : content.path("parts")) {
            if (!part.path("thought").asBoolean(false)) sb.append(part.path("text").asText(""));
        }
        return sb.toString().trim();
    }

    /** A short, one-line error message that fits in the database column. */
    public static String shortMessage(Exception e) {
        String msg = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
        msg = msg.replaceAll("\\s+", " ");
        return msg.length() > 200 ? msg.substring(0, 200) : msg;
    }
}
