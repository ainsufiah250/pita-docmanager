package com.pita.docmanager.service;

import com.lowagie.text.Document;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.pita.docmanager.model.ProjectDocument;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFFont;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/** Turns a list of documents into an Excel or PDF report. */
@Service
public class ReportService {

    private static final String[] HEADERS =
            {"No.", "Project name", "Year", "Category", "Tags", "Confidence", "Status", "File name"};

    public byte[] excel(List<ProjectDocument> docs) throws IOException {
        try (XSSFWorkbook book = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = book.createSheet("Project documents");
            XSSFFont bold = book.createFont();
            bold.setBold(true);
            CellStyle header = book.createCellStyle();
            header.setFont(bold);
            CellStyle percent = book.createCellStyle();
            percent.setDataFormat(book.createDataFormat().getFormat("0%"));

            Row top = sheet.createRow(0);
            int[] widths = {6, 45, 8, 20, 35, 12, 16, 45};
            for (int i = 0; i < HEADERS.length; i++) {
                top.createCell(i).setCellValue(HEADERS[i]);
                top.getCell(i).setCellStyle(header);
                sheet.setColumnWidth(i, widths[i] * 256);
            }
            int n = 0;
            for (ProjectDocument d : docs) {
                Row row = sheet.createRow(++n);
                row.createCell(0).setCellValue(n);
                row.createCell(1).setCellValue(text(d.projectName));
                if (d.projectYear != null) row.createCell(2).setCellValue(d.projectYear);
                row.createCell(3).setCellValue(text(d.category));
                row.createCell(4).setCellValue(text(d.tags));
                row.createCell(5).setCellValue(d.confidence);
                row.getCell(5).setCellStyle(percent);
                row.createCell(6).setCellValue(status(d));
                row.createCell(7).setCellValue(text(d.originalFileName));
            }
            sheet.createFreezePane(0, 1);
            book.write(out);
            return out.toByteArray();
        }
    }

    public byte[] pdf(List<ProjectDocument> docs) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Font title = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 16);
        Font normal = FontFactory.getFont(FontFactory.HELVETICA, 10);
        Font head = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9);
        Font cell = FontFactory.getFont(FontFactory.HELVETICA, 8);

        Document pdf = new Document(PageSize.A4.rotate(), 36, 36, 36, 36);
        PdfWriter.getInstance(pdf, out);
        pdf.open();
        pdf.add(new Paragraph("Project Document Report", title));
        pdf.add(new Paragraph("Chief Digital Officer's Office (CDO's Office), Universiti Malaysia Terengganu", normal));
        long review = docs.stream().filter(d -> "NEEDS_REVIEW".equals(d.status)).count();
        String now = LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"));
        Paragraph info = new Paragraph("Generated " + now + "   |   Documents: " + docs.size()
                + "   |   Needs review: " + review, normal);
        info.setSpacingAfter(12);
        pdf.add(info);

        PdfPTable table = new PdfPTable(new float[]{4, 24, 6, 13, 18, 10, 12, 21});
        table.setWidthPercentage(100);
        table.setHeaderRows(1); // repeat the header on every page
        for (String h : HEADERS) {
            PdfPCell c = new PdfPCell(new Phrase(h, head));
            c.setBackgroundColor(new Color(228, 231, 235));
            c.setPadding(5);
            table.addCell(c);
        }
        int n = 0;
        for (ProjectDocument d : docs) {
            String[] values = {String.valueOf(++n), text(d.projectName),
                    d.projectYear == null ? "-" : d.projectYear.toString(), text(d.category), text(d.tags),
                    Math.round(d.confidence * 100) + "%", status(d), text(d.originalFileName)};
            for (String v : values) {
                PdfPCell c = new PdfPCell(new Phrase(v, cell));
                c.setPadding(4);
                table.addCell(c);
            }
        }
        pdf.add(table);
        pdf.close();
        return out.toByteArray();
    }

    private static String text(String s) {
        return s == null ? "" : s;
    }

    private static String status(ProjectDocument d) {
        return text(d.status).replace('_', ' ');
    }
}
