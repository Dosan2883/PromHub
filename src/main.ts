import "./styles.css";
import { mountContentStudio } from "./features/content-studio/content-studio";
import { mountMobileApp } from "./features/mobile-app/mobile-app";
import { mountPostFeed } from "./features/post-feed/post-feed";

const application = document.querySelector<HTMLElement>("#app");

if (!application) {
  throw new Error("Application root was not found.");
}

application.innerHTML = `
  <div id="content-studio-root"></div>
  <div id="post-feed-root"></div>`;

const contentStudioRoot = document.querySelector<HTMLElement>("#content-studio-root");
const postFeedRoot = document.querySelector<HTMLElement>("#post-feed-root");

if (!contentStudioRoot || !postFeedRoot) {
  throw new Error("Feature roots were not found.");
}

mountContentStudio(contentStudioRoot);
mountPostFeed(postFeedRoot);
mountMobileApp();
