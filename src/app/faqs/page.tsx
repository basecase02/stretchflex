import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";

const { metadata, Page } = contentPage("/faqs");

export { metadata };
export default Page;
