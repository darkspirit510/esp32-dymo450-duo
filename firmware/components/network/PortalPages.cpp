#include "PortalPages.h"

#include <array>

namespace network {

namespace {

constexpr std::array<const char*, 4> kBarGlyphs = {"\xe2\x96\x82", "\xe2\x96\x84", "\xe2\x96\x86", "\xe2\x96\x88"};
constexpr const char* kLock = "\xf0\x9f\x94\x92";

constexpr const char* kStyle =
    "body{font:16px/1.4 system-ui,sans-serif;margin:0 auto;max-width:28rem;padding:16px;color:#1a1a1a;"
    "background:#fff}"
    "@media(prefers-color-scheme:dark){body{color:#eee;background:#161616}input,button{color:inherit}}"
    "h1{font-size:1.4rem}ul{list-style:none;padding:0;margin:0 0 12px}"
    ".net{display:flex;width:100%;justify-content:space-between;gap:8px;padding:12px;margin:0 0 6px;"
    "font:inherit;text-align:left;border:1px solid #8886;border-radius:8px;background:none}"
    ".bars .off{opacity:.25}"
    "label{display:block;margin:12px 0 4px}"
    "input{box-sizing:border-box;width:100%;padding:10px;font:inherit;border:1px solid #8888;border-radius:6px;"
    "background:none}"
    ".primary{margin-top:16px;width:100%;padding:12px;font:inherit;border:0;border-radius:8px;background:#0a5cd6;"
    "color:#fff}"
    ".link{font:inherit;border:0;background:none;color:#0a5cd6;padding:8px 0;text-decoration:underline}"
    ".error{padding:10px;border-radius:6px;background:#d633;}.note{font-size:.9rem;opacity:.75}";

constexpr const char* kScript =
    "<script>"
    "var s=document.getElementById('ssid'),p=document.getElementById('password');"
    "document.querySelectorAll('.net').forEach(function(b){b.onclick=function(){s.value=b.dataset.ssid;"
    "p.focus();};});"
    "document.getElementById('other').onclick=function(){s.value='';s.focus();};"
    "</script>";

std::string page(std::string_view title, std::string_view body, std::string_view head = {}) {
    std::string html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                       "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">";
    html += head;
    html += "<title>";
    html += title;
    html += "</title><style>";
    html += kStyle;
    html += "</style></head><body>";
    html += body;
    html += "</body></html>";
    return html;
}

std::string bars(int8_t rssi) {
    const int count = ScanList::bars(rssi);
    std::string html = "<span class=\"bars\" aria-label=\"Signal " + std::to_string(count) + " of 4\">";
    for (int i = 0; i < 4; i++) {
        if (i == count) {
            html += "<span class=\"off\">";
        }
        html += kBarGlyphs[static_cast<size_t>(i)];
    }
    if (count < 4) {
        html += "</span>";
    }
    html += "</span>";
    return html;
}

std::string networkList(const ScanList& networks) {
    if (networks.networks().empty()) {
        return "<p class=\"note\">No networks found. Rescan, or enter the name below.</p>";
    }
    std::string html = "<ul>";
    for (const auto& network : networks.networks()) {
        const std::string ssid = PortalPages::escape(network.ssid);
        html += "<li><button type=\"button\" class=\"net\" data-ssid=\"" + ssid + "\" data-bars=\"" +
                std::to_string(ScanList::bars(network.rssi)) + "\" data-secured=\"" +
                (network.secured ? "1" : "0") + "\"><span>" + ssid + "</span><span>" + bars(network.rssi);
        if (network.secured) {
            html += " ";
            html += kLock;
        }
        html += "</span></button></li>";
    }
    html += "</ul>";
    return html;
}

}  // namespace

std::string PortalPages::form(const ScanList& networks, const FormState& state) {
    std::string body = "<h1>DYMO setup</h1><p>Choose your home Wi-Fi.</p>";
    if (!state.error.empty()) {
        body += "<p class=\"error\" role=\"alert\">" + escape(state.error) + "</p>";
    }
    body += networkList(networks);
    body += "<button type=\"button\" class=\"link\" id=\"other\">Other network\xe2\x80\xa6</button>";
    body += "<form method=\"post\" action=\"/rescan\"><button type=\"submit\" class=\"link\">Rescan</button>"
            "<span class=\"note\"> The connection to this page may drop for a moment.</span></form>";
    body += "<form method=\"post\" action=\"/connect\">";
    body += "<label for=\"ssid\">Network name (SSID)</label>"
            "<input id=\"ssid\" name=\"ssid\" maxlength=\"32\" required autocapitalize=\"none\" "
            "autocorrect=\"off\" value=\"" +
            escape(state.ssid) + "\">";
    body += "<label for=\"password\">Password</label>"
            "<input id=\"password\" name=\"password\" type=\"password\" maxlength=\"64\" "
            "autocomplete=\"current-password\">"
            "<p class=\"note\">Leave empty for an open network.</p>";
    body += "<label for=\"hostname\">Hostname (optional)</label>"
            "<input id=\"hostname\" name=\"hostname\" maxlength=\"63\" autocapitalize=\"none\" autocorrect=\"off\" "
            "placeholder=\"" +
            escape(state.currentHostname) + "\" value=\"" + escape(state.hostname) + "\">";
    body += "<p class=\"note\">Lowercase letters, digits and -. The designer opens at http://&lt;hostname&gt;.local."
            "</p>";
    body += "<button type=\"submit\" class=\"primary\">Connect</button></form>";
    body += kScript;
    return page("DYMO setup", body);
}

std::string PortalPages::connecting(std::string_view ssid) {
    const std::string body = "<h1>Connecting to " + escape(ssid) +
                             "\xe2\x80\xa6</h1><p class=\"note\">This page updates by itself.</p>";
    return page("Connecting", body, "<meta http-equiv=\"refresh\" content=\"2;url=/result\">");
}

std::string PortalPages::connected(std::string_view ssid, std::string_view hostname, std::string_view ip) {
    const std::string local = "http://" + escape(hostname) + ".local";
    const std::string direct = "http://" + escape(ip);
    const std::string body = "<h1>Connected to " + escape(ssid) +
                             "</h1><p>Join your home Wi-Fi again, then open the designer at</p>"
                             "<p><a href=\"" +
                             local + "/\">" + local + "</a></p><p>or at</p><p><a href=\"" + direct + "/\">" + direct +
                             "</a></p><p class=\"note\">The DYMO-Setup network closes in a few seconds.</p>";
    return page("Connected", body);
}

std::string PortalPages::failed(std::string_view ssid) {
    const std::string body = "<h1>Could not join " + escape(ssid) +
                             "</h1><p>Check the network and the password, then try again.</p>"
                             "<p><a href=\"/\">Back to the networks</a></p>";
    return page("Not connected", body);
}

std::string PortalPages::escape(std::string_view text) {
    std::string escaped;
    escaped.reserve(text.size());
    for (const char c : text) {
        switch (c) {
            case '&':
                escaped += "&amp;";
                break;
            case '<':
                escaped += "&lt;";
                break;
            case '>':
                escaped += "&gt;";
                break;
            case '"':
                escaped += "&quot;";
                break;
            case '\'':
                escaped += "&#39;";
                break;
            default:
                escaped += c;
        }
    }
    return escaped;
}

}  // namespace network
