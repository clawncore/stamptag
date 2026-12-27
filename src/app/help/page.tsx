import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/support";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "How to Use · StampTag",
  description: "Print Shopify barcode and price-tag labels with StampTag.",
};

export default function HelpPage() {
  const email = supportEmail();
  return (
    <LegalPage title="How to Use" updated="24 December 2026">
      <p>
        StampTag prints barcode and price-tag labels from a Shopify catalog, a purchase order, or an inventory transfer.
        Quantities start at 0 so a print job never adds extras by accident.
      </p>

      <h2>Quick start</h2>
      <ol>
        <li>
          <strong>Install StampTag, then open it in its own browser tab.</strong> The install page is the StampTag home page. Enter the store domain and approve the Shopify permissions. In the Shopify Dev Dashboard, open StampTag, create a version, turn off Embed app in Shopify admin, and release that version. After that, opening StampTag from the store Apps list opens it in a new tab.
        </li>
        <li>
          <strong>Pick products or a purchase order.</strong> Search by title, SKU, or barcode, filter by collection, or
          choose a purchase order or transfer to load its quantities. Check a row to queue 1 label, or set a quantity above
          0 for every variant you want to print.
        </li>
        <li>
          <strong>Choose the label stock and start sticker.</strong> Pick an Avery sheet or a DYMO/Zebra thermal roll. On a
          partial Avery sheet, click the first unused sticker so earlier positions stay blank.
        </li>
        <li>
          <strong>Print or download at 100% / Actual Size.</strong> Use Print labels to open the print-ready PDF, or
          Download PDF to save the file. Print at 100% scale or Actual Size. Do not use Fit to page.
        </li>
      </ol>

      <h2>Printer alignment</h2>
      <ul>
        <li>Print the PDF at 100% scale, Actual Size, or “Default” scaling. Disable Fit to page, Shrink to fit, and Scale to fit.</li>
        <li>Avery 5160, 5163, and 5167 sheets are calibrated in inches. A scaled print shifts every sticker.</li>
        <li>For DYMO and Zebra rolls, set the printer paper size to the roll size, such as 2.25" × 1.25" or 3.5" × 1.125".</li>
        <li>Print one test page on plain paper, hold it against a label sheet, and confirm the first sticker lines up before using label stock.</li>
        <li>If the first row sits too high or low, check the printer’s unprintable margin and reprint at 100% before changing StampTag settings.</li>
      </ul>

      <h2>Barcodes</h2>
      <ul>
        <li>Variants with no barcode show a Missing barcode badge. Open Barcodes to generate CODE128, EAN-13, or UPC-A values.</li>
        <li>Generation skips variants that already have a barcode unless you opt in to overwrite them.</li>
        <li>StampTag checks the catalog for duplicate barcodes before and after generation. Scanners cannot tell two variants apart while they share a barcode.</li>
        <li>The sample catalog includes one intentional duplicate so you can see that warning. Change one of those barcodes before relying on a scan.</li>
      </ul>

      <h2>Support</h2>
      <p>
        Email <a href={`mailto:${email}`}>{email}</a> with the shop domain, the label stock you printed, and a photo of a
        misaligned sheet if the layout is off. This address is set with the <code>SUPPORT_EMAIL</code> environment variable
        and defaults to <code>support@stamptag.app</code>.
      </p>
      <p>
        Also see the <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Service</a>.
      </p>
    </LegalPage>
  );
}
