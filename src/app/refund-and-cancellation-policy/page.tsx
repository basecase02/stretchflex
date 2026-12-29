import { contentPage } from "@/lib/content-page";
import "@/styles/home.css";
import "@/styles/look-blocks.css";
import "@/styles/look-policy.css";

const { metadata, Page } = contentPage("/refund-and-cancellation-policy");

export { metadata };
export default Page;
