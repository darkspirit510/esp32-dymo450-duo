#include "http/StatusLine.h"

namespace http {

const char* StatusLine::of(int status) {
    switch (status) {
        case 200:
            return "200 OK";
        case 202:
            return "202 Accepted";
        case 302:
            return "302 Found";
        case 303:
            return "303 See Other";
        case 304:
            return "304 Not Modified";
        case 400:
            return "400 Bad Request";
        case 404:
            return "404 Not Found";
        case 409:
            return "409 Conflict";
        case 413:
            return "413 Content Too Large";
        case 502:
            return "502 Bad Gateway";
        case 503:
            return "503 Service Unavailable";
        default:
            return "500 Internal Server Error";
    }
}

}  // namespace http
