import { LegalPage } from "@/components/LegalPage";
import { supportEmail } from "@/lib/support";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Privacy Policy · StampTag",
  description: "How StampTag handles Shopify shop, product, and inventory data.",
};

export default function PrivacyPage() {
  const email = supportEmail();
  return (
    <LegalPage title="Privacy Policy" updated="27 December 2026">
      <p>
        This Privacy Policy describes how StampTag (“we”, “the app”) handles information when a merchant installs StampTag
        on a Shopify store. StampTag prints barcode and price-tag labels. It does not run a consumer storefront.
      </p>

      <h2>Who this covers</h2>
      <p>
        This policy covers merchants and staff who use StampTag, and Shopify’s review of the app. It does not cover
        Shopify’s own processing of store data. Shopify’s privacy policy applies to the Shopify platform.
      </p>

      <h2>Data we access from Shopify</h2>
      <p>After a merchant approves the app, StampTag requests these Admin API scopes:</p>
      <ul>
        <li>
          <code>read_products</code> and <code>write_products</code> to list products and variants, and to write generated
          barcodes back to variants that are missing one.
        </li>
        <li>
          <code>read_inventory</code> and <code>read_locations</code> to show stock counts and match print quantities to
          inventory.
        </li>
        <li>
          <code>read_inventory_purchase_orders</code> and <code>read_inventory_transfers</code> to load purchase-order and
          transfer quantities for label printing.
        </li>
      </ul>
      <p>
        We use that catalog data only to show the label printer, generate barcodes, and produce PDF labels. We do not sell
        catalog data.
      </p>

      <h2>Data we store</h2>
      <ul>
        <li>Shop domain, shop name, currency, granted plan, and the Shopify access token needed to call the Admin API.</li>
        <li>OAuth session and state records used to complete installation.</li>
        <li>Saved label templates, monthly label-print counts, per-product printed label counts, barcode overrides, and an optional store logo uploaded on Plus.</li>
      </ul>
      <p>
        StampTag does not store customer names, emails, phone numbers, addresses, order histories, or payment details. The
        app does not request customer or order scopes.
      </p>

      <h2>Cookies</h2>
      <p>
        StampTag sets an HttpOnly session cookie after Shopify OAuth so the app can recognize the installed shop.
        Demo mode may also store the selected plan in a cookie. These cookies are required for the app to function.
      </p>

      <h2>How we use information</h2>
      <ul>
        <li>Authenticate the shop and load products, inventory, purchase orders, and transfers.</li>
        <li>Generate missing barcodes and write them to Shopify when the merchant asks.</li>
        <li>Create printable PDFs and count labels against the monthly plan limit.</li>
        <li>Provide support when a merchant emails us.</li>
      </ul>

      <h2>Sharing</h2>
      <p>
        We share data with Shopify to provide the app, and with the hosting provider that runs StampTag and its database.
        We do not sell personal information. We disclose information if required by law.
      </p>

      <h2>Retention and deletion</h2>
      <p>
        We keep shop records while the app is installed. When a merchant uninstalls StampTag, Shopify sends a shop redact
        webhook and we delete that shop’s stored sessions, templates, usage, printed label counts, barcode overrides, logo, and access token.
        Merchants can also email {email} to request deletion.
      </p>

      <h2>GDPR mandatory webhooks</h2>
      <p>
        StampTag implements Shopify’s mandatory compliance webhooks:
      </p>
      <ul>
        <li>
          <code>customers/data_request</code> — StampTag stores no customer personal data, so there is no customer record
          to return. The webhook is acknowledged after Shopify’s HMAC is verified.
        </li>
        <li>
          <code>customers/redact</code> — StampTag stores no customer personal data, so there is no customer record to
          erase. The webhook is acknowledged after HMAC verification.
        </li>
        <li>
          <code>shop/redact</code> — after HMAC verification, StampTag deletes the shop’s stored app data.
        </li>
      </ul>
      <p>
        These endpoints reject requests that fail Shopify HMAC verification. Merchants and customers can also contact{" "}
        {email} to exercise access or deletion rights that apply under GDPR or similar laws.
      </p>

      <h2>Security</h2>
      <p>
        Access tokens are stored server-side and are not written into the PDF or the browser bundle. Session cookies are
        HttpOnly. No method of storage is completely secure, and merchants should uninstall the app if a staff account is
        compromised.
      </p>

      <h2>International processing</h2>
      <p>
        StampTag may process shop data in the region where the app is hosted. By installing the app, the merchant
        instructs us to process the catalog data needed to print labels.
      </p>

      <h2>Changes</h2>
      <p>We may update this policy. The date at the top of this page is the latest revision.</p>

      <h2>Contact</h2>
      <p>
        Questions about privacy: <a href={`mailto:${email}`}>{email}</a>. The support address is configured with{" "}
        <code>SUPPORT_EMAIL</code> and defaults to <code>support@stamptag.app</code>.
      </p>
    </LegalPage>
  );
}
