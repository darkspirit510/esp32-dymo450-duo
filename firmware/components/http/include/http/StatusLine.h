#pragma once

namespace http {

/// The status line esp_http_server sends for a status code: the designer API's and the Setup portal's.
class StatusLine {
public:
    /// `"200 OK"` and so on; an unlisted code is sent as `500 Internal Server Error`.
    static const char* of(int status);
};

}  // namespace http
