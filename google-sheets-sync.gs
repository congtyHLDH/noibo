/**
 * ============================================================================
 * GOOGLE APPS SCRIPT — ĐỒNG BỘ BÁO CÁO TỪ WEB NỘI BỘ HOÀNG LONG ĐỨC HIẾU
 * Hướng dẫn gắn vào Google Trang tính (chỉ làm 1 lần):
 * 1. Mở Google Trang tính của công ty -> Tiện ích mở rộng (Extensions) -> Apps Script
 * 2. Dán toàn bộ đoạn mã này -> bấm Lưu (Ctrl/Cmd + S)
 * 3. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment)
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 4. Copy URL Web App (dạng https://script.google.com/macros/s/.../exec)
 *    dán vào mục "Liên kết Google Trang tính" trong Web Nội Bộ.
 * ============================================================================
 */

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || "{}");
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var exportedAt = payload.exportedAt || new Date().toLocaleString("vi-VN");
    var rangeLabel = payload.dateRangeLabel || "Tất cả thời gian";

    writeFormattedSheet_(
      ss,
      "Xe đã rửa",
      "BÁO CÁO XE ĐÃ RỬA & DỊCH VỤ — CÔNG TY CP HOÀNG LONG ĐỨC HIẾU",
      "Kỳ báo cáo: " + rangeLabel + " · Đồng bộ lúc: " + exportedAt,
      ["Thời gian", "Đơn vị", "Dịch vụ", "Cỡ xe", "Số tiền (VNĐ)", "Biển số / Ghi chú"],
      payload.washRows || [],
      [5],
      [5]
    );

    writeFormattedSheet_(
      ss,
      "Nhập - Xuất kho",
      "BÁO CÁO NHẬP / XUẤT KHO — CÔNG TY CP HOÀNG LONG ĐỨC HIẾU",
      "Kỳ báo cáo: " + rangeLabel + " · Đồng bộ lúc: " + exportedAt,
      ["Thời gian", "Loại phiếu", "Đơn vị", "Mã hàng", "Tên hàng", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"],
      payload.txRows || [],
      [6, 7, 8],
      [6, 8]
    );

    writeFormattedSheet_(
      ss,
      "Hoàng Sơn -> Hoàng Long",
      "PHIẾU NHẬP HÀNG HOÀNG SƠN CHO BƠM KIM HOÀNG LONG",
      "Kỳ báo cáo: " + rangeLabel + " · Đồng bộ lúc: " + exportedAt,
      ["Thời gian", "Mã hàng", "Tên phụ tùng / Linh kiện", "Số lượng", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Dòng xe / Biển số", "Ghi chú giao nhận"],
      payload.hsToHlRows || [],
      [4, 5, 6],
      [4, 6]
    );

    writeFormattedSheet_(
      ss,
      "Tồn kho hiện tại",
      "TỒN KHO HIỆN TẠI — HOÀNG SƠN & AUTO ĐỨC HIẾU",
      "Cập nhật lúc: " + exportedAt,
      ["Kho / Đơn vị", "Mã hàng", "Tên mặt hàng", "Giá bán (VNĐ)", "Tồn kho", "Trạng thái", "Ghi chú / Dòng xe"],
      payload.stockRows || [],
      [4, 5],
      [5]
    );

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, sheetUrl: ss.getUrl(), updatedAt: exportedAt })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function writeFormattedSheet_(ss, name, title, subtitle, headers, rows, numCols, sumCols) {
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  sheet.clearContents();
  sheet.clearFormats();

  var colCount = headers.length;
  sheet.getRange(1, 1).setValue(title).setFontWeight("bold").setFontSize(12).setFontColor("#0A192F");
  sheet.getRange(2, 1).setValue(subtitle).setFontStyle("italic").setFontSize(10).setFontColor("#475569");

  var headerRange = sheet.getRange(3, 1, 1, colCount);
  headerRange
    .setValues([headers])
    .setBackground("#0A192F")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setHorizontalAlignment("center");

  if (rows.length > 0) {
    var dataRange = sheet.getRange(4, 1, rows.length, colCount);
    dataRange.setValues(rows).setVerticalAlignment("middle");
    numCols.forEach(function (colIdx) {
      sheet.getRange(4, colIdx, rows.length, 1).setNumberFormat("#,##0");
    });

    var sumRowIdx = 4 + rows.length;
    var sumRow = new Array(colCount).fill("");
    sumRow[0] = "TỔNG CỘNG (" + rows.length + " dòng)";
    sheet.getRange(sumRowIdx, 1, 1, colCount)
      .setValues([sumRow])
      .setBackground("#EDF1F7")
      .setFontWeight("bold")
      .setFontColor("#0A192F");

    sumCols.forEach(function (colIdx) {
      var colLetter = columnToLetter_(colIdx);
      sheet.getRange(sumRowIdx, colIdx)
        .setFormula("=SUM(" + colLetter + "4:" + colLetter + (sumRowIdx - 1) + ")")
        .setNumberFormat("#,##0");
    });
  }

  sheet.setFrozenRows(3);
  for (var c = 1; c <= colCount; c++) {
    sheet.autoResizeColumn(c);
  }
}

function columnToLetter_(col) {
  var temp = "";
  var letter = "";
  while (col > 0) {
    temp = (col - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    col = (col - temp - 1) / 26;
  }
  return letter;
}
