import { createApp } from "vue";
import { Quasar, Notify } from "quasar";
import "@quasar/extras/material-icons/material-icons.css";
import "quasar/dist/quasar.css";
import "./styles.css";
import App from "./App.vue";

createApp(App)
  .use(Quasar, {
    plugins: { Notify },
    config: {
      brand: {
        primary: "#EEA9A9",
        secondary: "#ffeded",
      },
      notify: {
        position: "bottom",
        timeout: 1800,
      },
    },
  })
  .mount("#app");
