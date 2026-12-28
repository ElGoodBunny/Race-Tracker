// Web manifest per race, so the icon on the home screen opens the page it was added from
// (docs/tasks/081-claude-gaeste-push.md). One for each logo: app.webmanifest, app-hell.webmanifest, app-schwarz.webmanifest.
// Colours are --bg in tokens.css.
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { LOGOS, logoSuffix } from "../../lib/logo";

export async function getStaticPaths() {
  const races = await getCollection("races");
  return races.flatMap(({ data }) =>
    LOGOS.map(({ name }) => ({ params: { race: data.slug, manifest: `app${logoSuffix(name)}` }, props: { title: data.title, city: data.city, icon: `/icon-512${logoSuffix(name)}.png` } })),
  );
}

export const GET: APIRoute = ({ params, props }) =>
  new Response(
    JSON.stringify({
      id: `/${params.race}`,
      name: props.title,
      short_name: props.city,
      lang: "de",
      start_url: `/${params.race}`,
      scope: "/",
      display: "standalone",
      background_color: "#FFFFFF",
      theme_color: "#FFFFFF",
      icons: [
        { src: props.icon, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: props.icon, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    }),
    { headers: { "content-type": "application/manifest+json" } },
  );
