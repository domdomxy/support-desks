package com.supportdesk.backend.exception;

/**
 * An attachment that is not an image or a video. Answered with HTTP 415.
 * It extends IllegalArgumentException so that callers which already treat bad input that way keep working.
 */
public class UnsupportedAttachmentTypeException extends IllegalArgumentException {

    public UnsupportedAttachmentTypeException(String filename) {
        super("\"" + filename + "\" cannot be attached. Only images (JPEG, PNG, GIF, WebP) "
                + "and videos (MP4, WebM, MOV) are allowed.");
    }
}
