import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/support";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "How to Use · StampTag",
  description: "Print Shopify barcode and price-tag labels with StampTag.",
};

function HelpFigure({
  src,
  alt,
  width,
  height,
  caption,
  callouts,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption: string;
  callouts: string[];
}) {
  return (
    <figure className="help-figure">
      <img src={src} alt={alt} width={width} height={height} />
      <figcaption>{caption}</figcaption>
      <ol className="help-callouts">
        {callouts.map((callout) => (
          <li key={callout}>{callout}</li>
        ))}
      </ol>
    </figure>
  );
}

export default function HelpPage() {
  const email = supportEmail();
  return (
    <LegalPage title="How to Use" updated="27 December 2026" wide>
      <p>
        StampTag prints barcode and price-tag labels from a Shopify catalog, a purchase order, or an inventory transfer.
        Quantities start at 0 so a print job includes only the labels you choose. The numbered labels on each screenshot
        match the list under that picture.
      </p>
      <p className="help-note">
        These screenshots use the sample catalog so every control is visible. Your store shows your own products. After
        you install StampTag from Shopify, open it from the store Apps list. The store is already connected, and StampTag
        runs inside Shopify Admin. On a phone, the numbered list under each picture repeats the labels in larger text.
      </p>

      <h2>1. Choose products</h2>
      <p>
        Search by title, SKU, or barcode, filter by collection, or choose a purchase order or transfer to load its
        quantities. Printed, Stock, Barcode, and This job can be used together, so you can show only products that are
        not printed yet and still in stock. Select not printed queues only products that have no printed labels yet.
        Select visible sets every matching row to 1. You can also check one row, or type a quantity. After a print, each
        row shows how many labels were printed and the quantities return to 0.
      </p>
      <HelpFigure
        src="/help/choose.jpg"
        alt="Print labels screen with numbered labels for Search, Select visible, Quantity, Label stock, and Print labels"
        width={1440}
        height={999}
        caption="Choose the products, set quantities, pick the label stock, then print."
        callouts={[
          "Search finds a product by title, SKU, or barcode.",
          "Select visible queues every matching product at quantity 1.",
          "Quantity is how many labels to print for that variant.",
          "Label stock chooses an Avery sheet or a DYMO or Zebra thermal roll.",
          "Print labels opens the print-ready PDF. Download PDF saves the file.",
        ]}
      />

      <h2>Keep track of printed labels</h2>
      <p>
        StampTag remembers which products already had labels printed. Each row shows Not printed, or Printed with the
        label count and date. Use Printed: Not printed yet when you come back later, and add Stock or Barcode if you want
        a smaller list. Printed today shows what already went out in this session. To print a product again, use Print
        again on that row, or Print again above the list. StampTag asks Print again? before it prints products that
        already have labels. Continue if you want another set.
      </p>

      <h2>2. Missing barcodes</h2>
      <p>
        StampTag prints the barcode saved on the Shopify variant. If that Barcode field is empty, the row shows a Missing
        barcode badge and the label preview says No barcode. A SKU can stand in only when the variant actually has a SKU.
      </p>
      <HelpFigure
        src="/help/missing.jpg"
        alt="Print labels screen with numbered labels for Generate missing barcodes, Show only missing, and the Missing barcode badge"
        width={1440}
        height={966}
        caption="Products with an empty Shopify Barcode field are marked before you print."
        callouts={[
          "Generate missing barcodes creates a unique EAN-13 for each empty variant and saves it back to Shopify.",
          "Show only missing sets the Barcode filter to products that still need a barcode.",
          "Missing barcode marks a variant whose Shopify Barcode field is empty.",
        ]}
      />

      <h2>3. Generate barcodes</h2>
      <p>
        Open Barcodes to choose CODE128, EAN-13, or UPC-A. Generation skips variants that already have a barcode unless
        you opt in to overwrite them. StampTag also checks the catalog for duplicate barcodes, because scanners cannot
        tell two variants apart while they share a barcode.
      </p>
      <HelpFigure
        src="/help/barcodes.jpg"
        alt="Barcodes screen with numbered labels for barcode format, Generate barcodes, the duplicate warning, and a variant with no barcode"
        width={1440}
        height={886}
        caption="Generate missing barcodes and fix any duplicate before you rely on a scan."
        callouts={[
          "Barcode format chooses EAN-13, UPC-A, or CODE128.",
          "Generate barcodes writes new values for the selected variants, or for every missing variant.",
          "Duplicate warning names variants that share one barcode.",
          "No barcode yet marks a variant that still needs a value.",
        ]}
      />

      <h2>4. Print, CSV, and the start sticker</h2>
      <p>
        Check the label preview, then print the PDF at 100% scale or Actual Size, with fit-to-page turned off. Leave the
        start sticker on 1 for a new Avery sheet. Change it only when the first stickers on that sheet are already used.
        Earlier positions stay blank, so a start at the last sticker prints one label in the corner.
      </p>
      <p>
        CSV batch sets quantities from a spreadsheet. Each line is a SKU or barcode, then the quantity. CSV upload is
        included on Pro.
      </p>
      <HelpFigure
        src="/help/sheet.jpg"
        alt="Print screen with numbered labels for Quantity, Label preview, Print at 100 percent, CSV batch, Load CSV, Start at sticker 1, and the first sticker"
        width={1440}
        height={1042}
        caption="Preview the label, print at 100% scale, and start a new sheet at sticker 1."
        callouts={[
          "Quantity is the number of labels for the selected variant.",
          "Label preview shows the title, price, and barcode that will print.",
          "Print at 100% keeps the Avery or thermal layout aligned.",
          "CSV batch loads quantities from a spreadsheet.",
          "Load CSV needs Pro. Download sample CSV shows the file format.",
          "Start at sticker 1 is the setting for a new sheet.",
          "First sticker is the top-left position on an Avery sheet.",
        ]}
      />

      <h2>5. Templates</h2>
      <p>
        A template saves the current label design, such as the Avery size, which fields show, and the barcode format.
        Saving templates is included on Pro. Team templates, custom sizes, and logo upload are included on Plus.
      </p>
      <HelpFigure
        src="/help/templates.jpg"
        alt="Templates screen with numbered labels for Template name and the Pro save button"
        width={1440}
        height={472}
        caption="Name the current design, then save it when the store is on Pro."
        callouts={[
          "Template name is the name you will see later when you reuse this design.",
          "Saving needs Pro. On Pro, this button saves the current design.",
        ]}
      />

      <h2>6. Plans and usage</h2>
      <p>
        Plans & Usage shows how many labels this store has printed this month. The Free plan includes 200 labels. Pro
        adds unlimited labels, CSV batches, and saved templates. Plus adds team templates, custom label sizes, and logo
        upload. Paid plans are billed through Shopify.
      </p>
      <HelpFigure
        src="/help/plans.jpg"
        alt="Plans and Usage screen with numbered labels for monthly usage, Free, Pro, and Plus"
        width={1440}
        height={742}
        caption="Check this month’s label count, then compare Free, Pro, and Plus."
        callouts={[
          "Labels used this month counts printable PDFs and resets at the start of each month.",
          "Free includes 200 labels a month, purchase orders, and standard Avery and thermal sizes.",
          "Pro adds unlimited labels, CSV batches, saved templates, and compare-at price tags.",
          "Plus adds team templates, custom dimensions, logo upload, and priority support.",
        ]}
      />

      <h2>Printer alignment</h2>
      <ul>
        <li>Print the PDF at 100% scale, Actual Size, or Default scaling. Turn off Fit to page, Shrink to fit, and Scale to fit.</li>
        <li>Avery 5160, 5163, and 5167 sheets are calibrated in inches. A scaled print shifts every sticker.</li>
        <li>For DYMO and Zebra rolls, set the printer paper size to the roll size, such as 2.25" × 1.25" or 3.5" × 1.125".</li>
        <li>Print one test page on plain paper, hold it against a label sheet, and confirm the first sticker lines up before using label stock.</li>
        <li>If the first row sits too high or low, check the printer’s unprintable margin and reprint at 100% before changing StampTag settings.</li>
      </ul>

      <h2>Support</h2>
      <p>
        Email <a href={`mailto:${email}`}>{email}</a> with the shop domain, the label stock you printed, and a photo of a
        misaligned sheet if the layout is off.
      </p>
      <p>
        Also see the <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Service</a>.
      </p>
    </LegalPage>
  );
}
