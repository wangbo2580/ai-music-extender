import type { Metadata } from "next";
import { siteConfig, findRoute, isPreviewDeployment } from "@/lib/site-config";
import { loadPageContent } from "@/lib/content-loader";
import { PageRenderer } from "@/components/PageRenderer";
import { SignInNotice } from "@/components/SignInNotice";

const homeRoute = findRoute("/") ?? siteConfig.routes[0];

export async function generateMetadata(): Promise<Metadata> {
  const content = await loadPageContent(homeRoute.contentKey, homeRoute);
  return {
    // The same chain PageRenderer uses for pageTitle/pageDescription.
    title: content.title || homeRoute.title || content.h1,
    description: (content.description || homeRoute.description || content.heroText || content.h1).slice(0, 300),
    robots: isPreviewDeployment()
      ? { index: false, follow: false }
      : { index: homeRoute.index, follow: true },
  };
}

export default async function HomePage() {
  const content = await loadPageContent(homeRoute.contentKey, homeRoute);
  // The sign-in cancel/failure banner (components/SignInNotice.tsx): silent
  // unless the URL carries ?sign_in=<error code> — a successful return never
  // shows one. A sibling of PageRenderer (which owns <html>), like Analytics
  // in app/layout.tsx; it renders nothing on the server and portals its
  // banner to the top of <body> in the browser, so no other flow moves.
  return (
    <>
      <PageRenderer route={homeRoute} content={content} config={siteConfig} />
      <SignInNotice />
    </>
  );
}
