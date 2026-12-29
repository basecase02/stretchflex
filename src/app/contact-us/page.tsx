import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-contact.css";

const { metadata, Page } = contentPage("/contact-us");

export { metadata };
export default Page;
