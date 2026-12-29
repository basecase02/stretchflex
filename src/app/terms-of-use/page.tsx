import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-policy.css";

const { metadata, Page } = contentPage("/terms-of-use");

export { metadata };
export default Page;
