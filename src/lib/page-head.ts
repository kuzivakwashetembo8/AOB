export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — A.O.B | Age of Abundance` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — A.O.B` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
