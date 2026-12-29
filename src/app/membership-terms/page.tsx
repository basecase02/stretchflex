import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-policy.css";

const { metadata, Page } = contentPage("/membership-terms");

export { metadata };
export default Page;
