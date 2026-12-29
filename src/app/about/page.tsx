import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-about.css";

const { metadata, Page } = contentPage("/about");

export { metadata };
export default Page;
