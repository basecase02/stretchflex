import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-gift.css";

const { metadata, Page } = contentPage("/gift-certificates");

export { metadata };
export default Page;
