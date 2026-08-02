import "./styles.css";
import { mountPostFeed } from "./features/post-feed/post-feed";

const application = document.querySelector<HTMLElement>("#app");

if (!application) {
  throw new Error("Application root was not found.");
}

mountPostFeed(application);
