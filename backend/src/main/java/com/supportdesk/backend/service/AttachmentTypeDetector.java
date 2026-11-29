package com.supportdesk.backend.service;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

/**
 * Decides whether an uploaded file is an image or a video that tickets accept.
 * The decision is made from the file's own first bytes (its "signature"), never from the file name
 * or from the content type sent by the browser, because both can be changed freely by the sender.
 * Everything that is not recognized as one of the formats below is refused.
 */
final class AttachmentTypeDetector {

    /** Extensions accepted in a file name (a name without extension is judged by its content only). */
    static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "gif", "webp", "mp4", "m4v", "mov", "webm"
    );

    /** Brands of the ISO media container (MP4/MOV family) that are images or audio, not videos. */
    private static final Set<String> NON_VIDEO_BRANDS = Set.of(
            "heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1", "avif", "avis",
            "M4A ", "M4B ", "M4P ", "crx ", "jp2 "
    );

    private AttachmentTypeDetector() {
    }

    /** The real media type of the content (for example {@code image/png}), or {@code null} when it is not allowed. */
    static String detect(byte[] d) {
        if (d == null) return null;
        if (startsWith(d, 0xFF, 0xD8, 0xFF)) {
            return "image/jpeg";
        }
        if (startsWith(d, 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) {
            return "image/png";
        }
        if (asciiAt(d, 0, "GIF87a") || asciiAt(d, 0, "GIF89a")) {
            return "image/gif";
        }
        if (asciiAt(d, 0, "RIFF") && asciiAt(d, 8, "WEBP")) {
            return "image/webp";
        }
        if (startsWith(d, 0x1A, 0x45, 0xDF, 0xA3) && containsAscii(d, 64, "webm")) {
            return "video/webm"; // Matroska/WebM container whose document type is "webm"
        }
        if (d.length >= 12 && asciiAt(d, 4, "ftyp")) {
            String brand = new String(d, 8, 4, StandardCharsets.ISO_8859_1);
            if (NON_VIDEO_BRANDS.contains(brand)) return null;
            return "qt  ".equals(brand) ? "video/quicktime" : "video/mp4";
        }
        return null;
    }

    /** True when the file name has no extension, or one of the allowed media extensions. */
    static boolean hasAllowedExtension(String filename) {
        int dot = filename.lastIndexOf('.');
        if (dot < 0 || dot == filename.length() - 1) return true;
        return ALLOWED_EXTENSIONS.contains(filename.substring(dot + 1).toLowerCase(Locale.ROOT));
    }

    private static boolean startsWith(byte[] d, int... expected) {
        if (d.length < expected.length) return false;
        for (int i = 0; i < expected.length; i++) {
            if ((d[i] & 0xFF) != expected[i]) return false;
        }
        return true;
    }

    private static boolean asciiAt(byte[] d, int offset, String text) {
        if (d.length < offset + text.length()) return false;
        for (int i = 0; i < text.length(); i++) {
            if (d[offset + i] != (byte) text.charAt(i)) return false;
        }
        return true;
    }

    private static boolean containsAscii(byte[] d, int window, String text) {
        int last = Math.min(d.length, window) - text.length();
        for (int start = 0; start <= last; start++) {
            if (asciiAt(d, start, text)) return true;
        }
        return false;
    }
}
