package com.pita.docmanager.config;

import com.pita.docmanager.model.AppUser;
import com.pita.docmanager.service.UserService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Runs before every request: finds who is logged in and what their role is.
 * The user is read from the database each time, so when the administrator turns off an account,
 * changes a role or resets a password, it works immediately.
 */
public class SessionFilter extends OncePerRequestFilter {

    private static final String USER_ID = "userId";
    private static final String PASSWORD_HASH = "passwordHash";

    private final UserService users;

    public SessionFilter(UserService users) {
        this.users = users;
    }

    /** Remembers the user in the session. A new session id stops others from using an old one. */
    public static void signIn(HttpServletRequest request, AppUser user) {
        request.getSession();
        request.changeSessionId();
        request.getSession().setAttribute(USER_ID, user.id);
        request.getSession().setAttribute(PASSWORD_HASH, user.passwordHash);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        HttpSession session = request.getSession(false);
        if (session != null && session.getAttribute(USER_ID) instanceof Long id) {
            users.find(id)
                    .filter(u -> u.active && u.passwordHash.equals(session.getAttribute(PASSWORD_HASH)))
                    .ifPresent(u -> {
                        // With a temporary password the person has no role yet, so they can only change the password.
                        List<SimpleGrantedAuthority> roles = u.mustChangePassword
                                ? List.of() : List.of(new SimpleGrantedAuthority("ROLE_" + u.role));
                        SecurityContextHolder.getContext()
                                .setAuthentication(new UsernamePasswordAuthenticationToken(u, null, roles));
                    });
        }
        chain.doFilter(request, response);
    }
}
