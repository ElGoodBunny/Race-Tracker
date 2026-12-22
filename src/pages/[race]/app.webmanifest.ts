// Web manifest per race, so the icon on the home screen opens the page it was added from
// (docs/tasks/081-claude-gaeste-push.md). Colours are --bg in tokens.css.
import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

export async function getStaticPaths() {
  const races = await getCollection("races");
  return races.map(({ data }) => ({ params: { race: data.slug }, props: { title: data.title, city: data.city } }));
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
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    }),
    { headers: { "content-type": "application/manifest+json" } },
  );
