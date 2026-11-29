package com.supportdesk.backend.service;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AttachmentTypeDetectorTest {

    private static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.ISO_8859_1);
    }

    private static byte[] ftyp(String brand) {
        return ascii("\u0000\u0000\u0000\u0018ftyp" + brand + "\u0000\u0000\u0000\u0000" + brand);
    }

    @Test
    void recognizesTheAllowedImages() {
        assertEquals("image/jpeg", AttachmentTypeDetector.detect(new byte[] { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE1 }));
        assertEquals("image/png", AttachmentTypeDetector.detect(
                new byte[] { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0 }));
        assertEquals("image/gif", AttachmentTypeDetector.detect(ascii("GIF89a....")));
        assertEquals("image/gif", AttachmentTypeDetector.detect(ascii("GIF87a....")));
        assertEquals("image/webp", AttachmentTypeDetector.detect(ascii("RIFF\u0001\u0002\u0003\u0004WEBPVP8 ")));
    }

    @Test
    void recognizesTheAllowedVideos() {
        assertEquals("video/mp4", AttachmentTypeDetector.detect(ftyp("isom")));
        assertEquals("video/mp4", AttachmentTypeDetector.detect(ftyp("mp42")));
        assertEquals("video/quicktime", AttachmentTypeDetector.detect(ftyp("qt  ")));
        byte[] webm = ascii("\u001A\u0045\u00DF\u00A3\u0001\u0000\u0000\u0000B\u0082\u0084webm");
        assertEquals("video/webm", AttachmentTypeDetector.detect(webm));
    }

    @Test
    void refusesEverythingElse() {
        assertNull(AttachmentTypeDetector.detect(null));
        assertNull(AttachmentTypeDetector.detect(new byte[0]));
        assertNull(AttachmentTypeDetector.detect(ascii("%PDF-1.7")));
        assertNull(AttachmentTypeDetector.detect(ascii("MZ\u0090\u0000")));                 // Windows program
        assertNull(AttachmentTypeDetector.detect(ascii("PK\u0003\u0004")));                 // zip, docx, xlsx...
        assertNull(AttachmentTypeDetector.detect(ascii("<svg xmlns=\"http://www.w3.org/2000/svg\"/>")));
        assertNull(AttachmentTypeDetector.detect(ascii("<html><script>alert(1)</script>")));
        assertNull(AttachmentTypeDetector.detect(ascii("#!/bin/sh\nrm -rf /")));
        assertNull(AttachmentTypeDetector.detect(ftyp("M4A ")));                            // audio in an MP4 container
        assertNull(AttachmentTypeDetector.detect(ftyp("heic")));                            // HEIC picture
        // Matroska (.mkv) shares the first bytes with WebM but is not WebM
        assertNull(AttachmentTypeDetector.detect(ascii("\u001A\u0045\u00DF\u00A3\u0001\u0000B\u0082matroska")));
    }

    @Test
    void checksTheExtensionOfTheFileName() {
        assertTrue(AttachmentTypeDetector.hasAllowedExtension("photo.JPG"));
        assertTrue(AttachmentTypeDetector.hasAllowedExtension("clip.mov"));
        assertTrue(AttachmentTypeDetector.hasAllowedExtension("pasted-image"));
        assertFalse(AttachmentTypeDetector.hasAllowedExtension("photo.txt"));
        assertFalse(AttachmentTypeDetector.hasAllowedExtension("holiday.png.exe"));
        assertFalse(AttachmentTypeDetector.hasAllowedExtension("logo.svg"));
    }
}
