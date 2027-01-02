import { AppRegistry, Text, View } from "react-native";
import { AskBar, FeatureCard, RequestButton, YouAsked, openYouAsked } from "../../src";

// A page for ask.mjs: the widget with a real key, against the pretend API the test puts in place of fetch.
const q = new URLSearchParams((globalThis as { location?: { search?: string } }).location?.search ?? "");

(globalThis as { openYouAsked?: unknown }).openYouAsked = openYouAsked;

function App() {
  return (
    <YouAsked appKey="ya_pub_test" apiUrl="https://api.test" appName="Penny" appearance={{ mode: q.get("scheme") === "dark" ? "dark" : "light" }}>
      <View style={{ flex: 1, padding: 24, paddingTop: 64, backgroundColor: q.get("scheme") === "dark" ? "#0b1020" : "#f4f6fb" }}>
        <Text style={{ fontSize: 28, fontWeight: "800", color: q.get("scheme") === "dark" ? "#f4f6fa" : "#141b2d" }}>Hello, Sam</Text>
        {q.has("card") && <FeatureCard />}
        {q.has("entries") && (
          <View style={{ gap: 14, marginTop: 20 }}>
            <AskBar />
            <FeatureCard />
            <RequestButton variant="row" />
            <RequestButton />
          </View>
        )}
      </View>
    </YouAsked>
  );
}

AppRegistry.registerComponent("App", () => App);
AppRegistry.runApplication("App", { rootTag: document.getElementById("root") });
