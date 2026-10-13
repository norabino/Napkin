fetch('https://fr.openfoodfacts.org/cgi/search.pl?search_terms=pomme&search_simple=1&action=process&json=1&page_size=3&lc=fr&cc=fr')
  .then(r => r.json())
  .then(d => {
    d.products.forEach(p => console.log("Name:", p.product_name, "Name_FR:", p.product_name_fr, "Brands:", p.brands));
  });
