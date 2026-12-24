import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/support";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Terms of Service · StampTag",
  description: "Terms for using the StampTag Shopify label printer.",
};

export default function TermsPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Terms of Service" updated="24 December 2026">
      <p>
        These Terms of Service govern use of StampTag, a Shopify app that prints barcode and price-tag labels. By
        installing or using StampTag, the merchant agrees to these terms.
      </p>

      <h2>The service</h2>
      <p>
        StampTag lets a merchant select products, purchase orders, transfers, or CSV rows and download a PDF of barcode or
        price-tag labels. Features depend on the plan. Sample data is shown only when Shopify credentials are not
        configured.
      </p>

      <h2>Shopify account and scopes</h2>
      <p>
        A live store install requires a Shopify staff account with permission to approve apps. StampTag requests product
        read and write access, inventory and location read access, and purchase-order and transfer read access. The
        merchant is responsible for the accuracy of catalog data, barcodes, and printed labels used in their store.
      </p>

      <h2>Plans and billing</h2>
      <ul>
        <li>Free includes up to 200 labels per calendar month, purchase-order and transfer printing, and standard Avery and thermal sizes.</li>
        <li>Pro is $9 per month and adds unlimited labels, CSV bulk batches, and saved templates.</li>
        <li>Plus is $19 per month and adds multi-location or team templates, custom dimensions, and logo upload.</li>
      </ul>
      <p>
        Paid plans are billed through Shopify Managed Pricing. Charges, trials, upgrades, downgrades, and cancellations
        follow Shopify’s billing terms and appear on the merchant’s Shopify invoice. StampTag does not collect card
        numbers. Unused Free labels do not roll over. The monthly counter resets at the start of each UTC month.
      </p>

      <h2>Acceptable use</h2>
      <p>
        Merchants may use StampTag only for their own Shopify stores and staff. They may not misuse the Admin API, attempt
        to access another shop’s data, or use the app to print unlawful material.
      </p>

      <h2>Merchant responsibilities</h2>
      <p>
        The merchant must print PDFs at 100% / Actual Size, check barcode scans before relying on them, and confirm that
        prices and compare-at prices on labels match the store. StampTag does not guarantee that a given printer, driver,
        or label stock will align without a test print.
      </p>

      <h2>Privacy</h2>
      <p>
        Handling of shop data is described in the <a href="/privacy">Privacy Policy</a>, including Shopify’s mandatory
        GDPR webhooks. StampTag does not store customer personal information.
      </p>

      <h2>Availability</h2>
      <p>
        We aim to keep StampTag available, but the app may be interrupted for maintenance, hosting faults, or Shopify API
        outages. We may change or discontinue features with reasonable notice when practical.
      </p>

      <h2>Disclaimer and limitation of liability</h2>
      <p>
        StampTag is provided as is. To the extent permitted by law, we are not liable for lost profits, misprinted labels,
        scanner mismatches, or indirect damages. Our total liability for a claim relating to the app is limited to the
        fees the merchant paid for StampTag in the three months before the claim.
      </p>

      <h2>Termination</h2>
      <p>
        A merchant may stop using StampTag by uninstalling it in Shopify. We may suspend access if these terms are
        breached or if required by Shopify. After uninstall and the shop redact webhook, stored app data for that shop is
        deleted.
      </p>

      <h2>Changes</h2>
      <p>We may update these terms. Continued use after the updated date means the merchant accepts the revised terms.</p>

      <h2>Contact</h2>
      <p>
        Questions about these terms: <a href={`mailto:${email}`}>{email}</a>. The support address is configured with{" "}
        <code>SUPPORT_EMAIL</code> and defaults to <code>support@stamptag.app</code>.
      </p>
    </LegalPage>
  );
}
