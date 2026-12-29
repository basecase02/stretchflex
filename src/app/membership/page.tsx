import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-membership.css";

const { metadata, Page } = contentPage("/membership");

export { metadata };
export default Page;
