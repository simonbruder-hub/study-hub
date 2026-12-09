import { createApp } from "vue";
import "@fontsource-variable/inter/opsz.css";
import "./styles/tokens.css";
import "./styles/designs";
import "./styles/base.css";
import App from "./App.vue";
import { initAppearance } from "./state/appearance";
import { boot } from "./state/app";

initAppearance();
createApp(App).mount("#app");
void boot();

// Der Planer gehört zur App des Study Hub: derselbe Service Worker wie auf der Startseite, eine Ebene höher
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && !import.meta.env.DEV) {
  navigator.serviceWorker.register("../sw.js", { scope: "../" }).catch(() => undefined);
}
