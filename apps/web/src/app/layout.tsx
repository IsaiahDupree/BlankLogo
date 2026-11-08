import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import Providers from "@/components/providers";
import { analyticsId } from "@/lib/analytics-config";

const inter = Inter({ subsets: ["latin"] });

const META_PIXEL_ID = analyticsId(process.env.NEXT_PUBLIC_META_PIXEL_ID || "10039038026189444", "meta");
const GA_MEASUREMENT_ID = analyticsId(process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID, "ga4");

export const metadata: Metadata = {
  metadataBase: new URL("https://www.blanklogo.app"),
  title: {
    default: "Video Watermark Removal",
    template: "%s | BlankLogo",
  },
  description:
    "BlankLogo is a video watermark removal tool. Upload a supported video or submit a URL, review the result, and download your export.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* Facebook Domain Verification */}
        <meta name="facebook-domain-verification" content="nk3uy34a0jkikq80nohcxwistxne25" />
      </head>
      <body className={inter.className}>
        {GA_MEASUREMENT_ID ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', ${JSON.stringify(GA_MEASUREMENT_ID)}, {
                  page_title: document.title,
                  page_location: window.location.href,
                });
              `}
            </Script>
          </>
        ) : null}
        {/* Meta Pixel Base Code with CAPI Deduplication */}
        {META_PIXEL_ID ? <Script id="meta-pixel" strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', ${JSON.stringify(META_PIXEL_ID)});
            
            // Generate event_id for CAPI deduplication
            var eventId = 'pv_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2,10);
            fbq('track', 'PageView', { eventId: eventId });
            
            // Send to CAPI for deduplication (async, non-blocking)
            (function() {
              var cookies = document.cookie.split(';').reduce(function(acc, c) {
                var parts = c.trim().split('=');
                acc[parts[0]] = parts[1];
                return acc;
              }, {});
              
              fetch('/api/track/pageview', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  eventId: eventId,
                  sourceUrl: window.location.href,
                  fbc: cookies['_fbc'],
                  fbp: cookies['_fbp']
                }),
                keepalive: true
              }).catch(function() {});
            })();
          `}
        </Script> : null}
        {META_PIXEL_ID ? <noscript>
          <img
            height="1"
            width="1"
            style={{ display: "none" }}
            src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
            alt=""
          />
        </noscript> : null}
        <Providers>{children}</Providers>
      <nav aria-label="Practical guides" style={{textAlign:"center",padding:"24px"}}><a href="/learn">Guides and practical articles</a></nav>
      </body>
    </html>
  );
}
