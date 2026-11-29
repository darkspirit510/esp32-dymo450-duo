#include "http/JsonWriter.h"
#include "unity.h"

using http::JsonWriter;

void test_an_array_places_commas_between_its_values() {
    JsonWriter json;
    json.beginObject().key("a").beginArray();
    json.number(1).string("two").boolean(true).null();
    json.beginObject().key("x").number(3).endObject();
    json.beginObject().endObject();
    json.endArray().key("b").beginArray().endArray().endObject();

    TEST_ASSERT_EQUAL_STRING(R"({"a":[1,"two",true,null,{"x":3},{}],"b":[]})", json.text().c_str());
}

void runJsonWriterTests() {
    RUN_TEST(test_an_array_places_commas_between_its_values);
}
