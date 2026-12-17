const { PAGE_SIZE } = require("./constants");

// Turns ?page=3 into safe numbers. Returns the SQL offset and the page info for the view.
function paginate(query, total, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(total / size));
  let page = parseInt(query.page, 10);
  if (!Number.isInteger(page) || page < 1) page = 1;
  if (page > pages) page = pages;
  return { page, pages, size, offset: (page - 1) * size, total };
}

// Builds a link that keeps the current filters and changes only the page number.
function pageLink(query, page) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query || {})) {
    if (key !== "page" && typeof value === "string" && value !== "") params.set(key, value);
  }
  params.set("page", String(page));
  return "?" + params.toString();
}

module.exports = { paginate, pageLink };
