// Each import/export runs in a short-lived worker, separate from the map.
const fail = (message) => {
  throw Error(message);
};
self.onmessage = async ({ data: { file, rows, csv, mode } }) => {
  try {
    const isGeo = mode === "theme" && /\.geojson$/i.test(file.name);
    const isCsv = file ? /\.csv$/i.test(file.name) : csv;
    if (
      file &&
      !isGeo &&
      (!/\.(csv|xlsx)$/i.test(file.name) || file.size > 15 * 1024 * 1024)
    )
      fail("Gunakan .xlsx atau .csv hingga 15 MB.");
    if (isGeo && file.size > 35 * 1024 * 1024)
      fail("Ukuran GeoJSON maksimal 35 MB.");
    if (!isGeo)
      importScripts(
        isCsv ? "../vendor/papaparse.min.js" : "../vendor/exceljs.min.js",
      );
    if (!file) {
      if (csv) {
        postMessage({
          blob: new Blob(
            [
              "\ufeff",
              Papa.unparse(rows, {
                escapeFormulae: /^(?:[=+@\t\r]|-(?!\d+(?:[.,]\d+)?$))/,
              }),
            ],
            { type: "text/csv;charset=utf-8" },
          ),
        });
      } else {
        const book = new ExcelJS.Workbook(),
          sheet = book.addWorksheet("Jatikuat", {
            views: [{ state: "frozen", ySplit: 1 }],
          });
        sheet.addRows(rows);
        rows[0].forEach((s, i) => {
          const col = sheet.getColumn(i + 1);
          col.width = Math.max(21, Math.min(40, s.length + 4));
          if (rows.slice(1, 20).every((row) => typeof row[i] === "string"))
            col.numFmt = "@";
        });
        sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
        sheet.getRow(1).eachCell((c) => {
          c.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF006F60" },
          };
        });
        sheet.autoFilter = {
          from: { row: 1, column: 1 },
          to: { row: 1, column: rows[0].length },
        };
        postMessage({
          blob: new Blob([await book.xlsx.writeBuffer()], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
        });
      }
      return;
    }
    if (isGeo) {
      const collection = JSON.parse(await file.text());
      const items = collection.features;
      if (
        collection.type !== "FeatureCollection" ||
        !Array.isArray(items) ||
        !items.length ||
        items.length > 50000
      )
        fail("Gunakan FeatureCollection GeoJSON berisi 1–50.000 fitur.");
      const fields = new Set();
      for (const f of items) {
        for (const [key, value] of Object.entries(f.properties || {})) {
          if (
            ["string", "number", "boolean"].includes(typeof value) &&
            !/ketua|telepon|email|alamat|nama_wke|^nik$/i.test(key)
          )
            fields.add(key);
        }
        if (fields.size > 150 || fields.size * items.length > 1000000)
          fail(
            "Terlalu banyak atribut. Pilih hanya variabel yang akan dipetakan.",
          );
      }
      const headers = [...fields];
      rows = [
        headers,
        ...items.map((f) =>
          headers.map((h) => {
            const value = f.properties?.[h];
            if (typeof value === "number" && Math.abs(value) >= 1e15)
              fail("Gunakan teks untuk angka 16 digit.");
            return value == null || typeof value === "object"
              ? ""
              : String(value);
          }),
        ),
      ];
    } else if (isCsv) {
      const parsed = Papa.parse(await file.text(), {
        skipEmptyLines: "greedy",
        delimitersToGuess: [",", ";", "\t"],
      });
      if (parsed.errors.some((e) => e.type === "Quotes"))
        fail("Tanda kutip CSV tidak berpasangan.");
      rows = parsed.data;
    } else {
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(await file.arrayBuffer());
      const sheet = book.worksheets[0];
      if (!sheet || sheet.rowCount > 50001 || sheet.columnCount > 150)
        fail(
          "Gunakan lembar pertama dengan maksimal 50.000 baris dan 150 kolom.",
        );
      rows = [];
      sheet.eachRow((row) => {
        const cells = [];
        row.eachCell((cell, i) => {
          const v = cell.value;
          const value = cell.formula ? cell.result : v;
          if (typeof value === "number" && Math.abs(value) >= 1e15)
            fail(
              "Angka 16 digit di " +
                cell.address +
                " berisiko dibulatkan Excel. Masukkan ulang kode asli sebagai teks.",
            );
          cells[i - 1] =
            value instanceof Date
              ? value.toISOString().slice(0, 10)
              : typeof value === "object"
                ? cell.text
                : (value ?? "");
        });
        if (cells.some((c) => String(c ?? "").trim())) rows.push(cells);
      });
    }
    if (rows.length < 2)
      fail("Berkas perlu judul kolom dan minimal satu baris data.");
    const headers = Array.from(rows.shift(), (h) => String(h ?? "").trim());
    if (headers.some((h) => !h) || new Set(headers).size !== headers.length)
      fail("Judul kolom wajib terisi dan unik.");
    if (
      rows.length > 50000 ||
      headers.length > 150 ||
      headers.length * rows.length > 1000000
    )
      fail("Batasi hingga 50.000 baris, 150 kolom, dan satu juta sel.");
    const body = rows.map((r, i) => {
      if (r.length > headers.length)
        fail(
          "Kolom berlebih pada baris data " +
            (i + 1) +
            ". Periksa pemisah CSV.",
        );
      return headers.map((_, k) => r[k] ?? "");
    });
    postMessage({ headers, body });
  } catch (e) {
    postMessage({ error: e.message || "Berkas tidak dapat dibaca." });
  }
};
