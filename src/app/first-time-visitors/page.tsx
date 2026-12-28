import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";

const { metadata, Page } = contentPage("/first-time-visitors");

export { metadata };
export default Page;
