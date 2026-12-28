import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-intro.css";

const { metadata, Page } = contentPage("/first-time-visitors/intro-offer");

export { metadata };
export default Page;
