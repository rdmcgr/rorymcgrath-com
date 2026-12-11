const normalize = text => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’‘]/g, "'").toLowerCase();

// Broad browsing groups are separate from the detailed labels on each sleeve.
export const genreGroups = [
  { label: "Hip Hop", genres: ["Hip-Hop", "East Coast Hip-Hop", "West Coast Hip-Hop", "Southern Hip-Hop", "Alternative Hip-Hop", "Hip-Hop Soul"] },
  { label: "Rock/Pop", genres: ["Rock", "Pop", "Pop Rock", "Alternative Rock", "Indie Rock", "Hard Rock", "Grunge", "Britpop", "Folk Rock", "Industrial Rock", "Funk Rock", "New Wave", "Synth Pop", "Power Pop", "Alternative Pop", "R&B", "Hip-Hop Soul"] },
  { label: "Metal/Heavy Metal", genres: ["Heavy Metal", "Alternative Metal", "Nu Metal", "Rap Metal", "Metalcore", "Mathcore", "Melodic Death Metal", "Gothic Metal", "Doom Metal", "Thrash Metal", "Groove Metal"] },
  { label: "Punk/Hardcore Punk", genres: ["Punk Rock", "Hardcore Punk", "Post-Hardcore", "Pop Punk", "Ska Punk", "Street Punk", "Folk Punk", "Emo", "Metalcore", "Mathcore", "Rap Rock"] },
];

export function albumGenreGroups(album) {
  return genreGroups.filter(group => group.genres.some(genre => album.genres.includes(genre))).map(group => group.label);
}

export function selectAlbums(albums, { query = "", genre = "", year = "", sort = "oldest", collection = "all" } = {}) {
  const needle = normalize(query.trim());
  return albums.filter(album =>
    (collection === "all" || album.favoriteCollection === collection) &&
    normalize(`${album.title} ${album.artist}`).includes(needle) &&
    (!genre || albumGenreGroups(album).includes(genre)) && (!year || String(album.year) === year)
  ).sort((a, b) => {
    const alphabetical = a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title);
    if (sort === "newest") return b.year - a.year || alphabetical;
    if (sort === "oldest") return a.year - b.year || alphabetical;
    if (sort === "title") return a.title.localeCompare(b.title) || alphabetical;
    return alphabetical;
  });
}

export function setupMusic(panel) {
  const find = selector => panel.querySelector(selector);
  const loading = find("#music-loading");
  const retry = find("#music-retry");
  const catalog = find("#music-catalog");
  const search = find("#music-search");
  const genre = find("#music-genre");
  const year = find("#music-year");
  const sort = find("#music-sort");
  const reset = find("#music-reset");
  const empty = find("#music-empty");
  const collectionButtons = [...panel.querySelectorAll("[data-music-collection]")];
  let collection = "all";
  let albums;
  let pending = false;

  function render() {
    const matches = selectAlbums(albums, { query: search.value, genre: genre.value, year: year.value, sort: sort.value, collection });
    find(".music-list").replaceChildren(...matches.map(album => {
      const item = document.createElement("li");
      const cover = document.createElement("div");
      cover.className = "album-cover";
      cover.setAttribute("aria-hidden", "true");
      const fallback = document.createElement("span");
      fallback.textContent = album.title;
      cover.append(fallback);
      if (album.cover) {
        const image = document.createElement("img");
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";
        image.referrerPolicy = "no-referrer";
        image.addEventListener("error", () => image.remove(), { once: true });
        image.src = album.cover;
        cover.append(image);
      }
      const title = document.createElement("h3");
      title.textContent = album.title;
      const artist = document.createElement("p");
      artist.textContent = album.artist;
      const meta = document.createElement("p");
      meta.className = "album-meta";
      meta.textContent = `${album.year} · ${album.genres.join(" / ")}`;
      item.append(cover, title, artist, meta);
      return item;
    }));
    find("#music-count").textContent = `${matches.length} ${matches.length === 1 ? "album" : "albums"}${matches.length !== albums.length ? ` of ${albums.length}` : ""}`;
    for (const button of collectionButtons) button.setAttribute("aria-pressed", String(button.dataset.musicCollection === collection));
    reset.hidden = collection === "all" && !search.value && !genre.value && !year.value && sort.value === "oldest";
    empty.hidden = matches.length > 0;
    empty.textContent = albums.length ? "No albums match these filters. Try another genre or year, or clear the filters." : "The first albums are coming soon. Check back for my favorites.";
  }

  async function load() {
    if (albums || pending) return;
    pending = true;
    loading.hidden = false;
    loading.textContent = "Loading albums…";
    retry.hidden = true;
    try {
      const response = await fetch(new URL("./catalog.json", import.meta.url), { cache: "no-cache" });
      if (!response.ok) throw new Error("Unable to load albums");
      const data = await response.json();
      if (!Array.isArray(data.albums) || data.albums.some(album =>
        typeof album.title !== "string" || typeof album.artist !== "string" ||
        !Number.isInteger(album.year) || !Array.isArray(album.genres) ||
        album.genres.some(value => typeof value !== "string") ||
        (album.cover !== undefined && (typeof album.cover !== "string" || !/^(https:\/\/|\.\/)/.test(album.cover)))
      )) throw new Error("Invalid album catalog");
      albums = data.albums;
      for (const button of collectionButtons) {
        const group = button.dataset.musicCollection;
        button.disabled = group !== "all" && albums.filter(album => album.favoriteCollection === group).length !== 10;
      }
      find("#music-picks-note").hidden = collectionButtons.every(button => !button.disabled);
      const genres = genreGroups.map(group => group.label);
      const years = [...new Set(albums.map(album => album.year))].sort((a, b) => b - a);
      genre.replaceChildren(new Option("All genres", ""), ...genres.map(value => new Option(value, value)));
      year.replaceChildren(new Option("All years", ""), ...years.map(value => new Option(String(value), String(value))));
      render();
      catalog.hidden = false;
      loading.hidden = true;
    } catch {
      albums = undefined;
      loading.textContent = "The album collection couldn’t load.";
      retry.hidden = false;
    } finally {
      pending = false;
    }
  }

  search.addEventListener("input", render);
  for (const control of [genre, year, sort]) control.addEventListener("change", render);
  reset.addEventListener("click", () => {
    search.value = genre.value = year.value = "";
    sort.value = "oldest";
    collection = "all";
    render();
    search.focus();
  });
  for (const button of collectionButtons) button.addEventListener("click", () => {
    collection = button.dataset.musicCollection;
    // A top-ten shortcut should show the entire selection, even after filtering.
    search.value = genre.value = year.value = "";
    render();
  });
  retry.addEventListener("click", load);
  return { load };
}
