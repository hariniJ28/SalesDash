import Papa from 'papaparse';
import * as XLSX from 'xlsx';

// Standardized headers we want in the final processed array
const STANDARD_HEADERS = [
  'Order ID', 'Order Date', 'Customer ID', 'Product ID', 'Product Name',
  'Category', 'Sub-Category', 'Unit Price', 'Quantity', 'Revenue',
  'Cost', 'Profit', 'Margin %', 'Region', 'Country', 'Payment Method'
];

// Fuzzy matching dictionary to map user headers to standardized headers
const HEADER_MAP = {
  'order id': 'Order ID', 'order_id': 'Order ID', 'transaction id': 'Order ID', 'id': 'Order ID',
  'order date': 'Order Date', 'order_date': 'Order Date', 'date': 'Order Date', 'sales date': 'Order Date',
  'customer id': 'Customer ID', 'customer_id': 'Customer ID', 'client id': 'Customer ID',
  'product id': 'Product ID', 'product_id': 'Product ID', 'item id': 'Product ID',
  'product name': 'Product Name', 'product': 'Product Name', 'item': 'Product Name', 'item name': 'Product Name',
  'category': 'Category', 'product category': 'Category', 'dept': 'Category', 'department': 'Category',
  'sub-category': 'Sub-Category', 'sub_category': 'Sub-Category', 'subcategory': 'Sub-Category', 'sub category': 'Sub-Category',
  'unit price': 'Unit Price', 'price': 'Unit Price', 'unit_price': 'Unit Price',
  'quantity': 'Quantity', 'qty': 'Quantity', 'units': 'Quantity', 'units sold': 'Quantity',
  'revenue': 'Revenue', 'sales': 'Revenue', 'total sales': 'Revenue', 'amount': 'Revenue', 'sales amount': 'Revenue',
  'cost': 'Cost', 'total cost': 'Cost', 'expenses': 'Cost', 'cogs': 'Cost',
  'profit': 'Profit', 'margin': 'Profit', 'earnings': 'Profit', 'net profit': 'Profit',
  'region': 'Region', 'territory': 'Region', 'market': 'Region',
  'country': 'Country', 'nation': 'Country', 'state': 'Country', 'city': 'Country',
  'payment method': 'Payment Method', 'payment': 'Payment Method', 'payment_method': 'Payment Method'
};

// Convert Excel serial date code to YYYY-MM-DD
function parseExcelDate(serial) {
  if (typeof serial === 'string') {
    // If it's already a date string, return normalized
    const date = new Date(serial);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split('T')[0];
    }
  }
  if (typeof serial === 'number' && serial > 0) {
    const utc_days = Math.floor(serial - 25569);
    const utc_value = utc_days * 86400;
    const date_info = new Date(utc_value * 1000);
    
    // Excel leap year bug adjustment (Excel thinks 1900 was a leap year)
    const fractional_day = serial - Math.floor(serial) + 0.0000001;
    let total_milliseconds = Math.floor(86400000 * fractional_day);
    const date = new Date(date_info.getTime() + total_milliseconds);
    
    // Format as YYYY-MM-DD
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return null;
}

// Convert arbitrary date strings to YYYY-MM-DD
function normalizeDate(val) {
  if (!val) return '';
  if (typeof val === 'number') {
    return parseExcelDate(val) || '';
  }
  
  // Try direct parsing
  const cleanVal = String(val).trim();
  
  // Handle DD/MM/YYYY or MM/DD/YYYY variations
  let d = new Date(cleanVal);
  if (isNaN(d.getTime())) {
    // Let's try matching typical patterns like DD-MM-YYYY or DD.MM.YYYY
    const parts = cleanVal.split(/[-./]/);
    if (parts.length === 3) {
      // Check if it's year first or year last
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        d = new Date(parts[0], parts[1] - 1, parts[2]);
      } else if (parts[2].length === 4) {
        // DD-MM-YYYY or MM-DD-YYYY
        // Default to MM-DD-YYYY or let Javascript decide
        // Let's see if parts[0] > 12, then it's DD-MM-YYYY
        const p0 = parseInt(parts[0], 10);
        const p1 = parseInt(parts[1], 10);
        if (p0 > 12) {
          d = new Date(parts[2], p1 - 1, p0);
        } else {
          d = new Date(parts[2], p0 - 1, p1);
        }
      }
    }
  }

  if (isNaN(d.getTime())) {
    return cleanVal; // Return raw if parsing failed, we will fall back safely
  }

  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// Normalize numeric values
function normalizeNum(val) {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return val;
  const cleaned = String(val).replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

// Core normalization engine for loaded rows
function normalizeRows(rawRows) {
  if (!rawRows || rawRows.length === 0) return [];
  
  // Detect first row headers mapping
  const sampleRow = rawRows[0];
  const keys = Object.keys(sampleRow);
  const mappedKeys = {};

  keys.forEach(key => {
    const cleanKey = key.toLowerCase().trim();
    if (HEADER_MAP[cleanKey]) {
      mappedKeys[HEADER_MAP[cleanKey]] = key;
    } else {
      // Find standard headers that match partially
      const matchedStandard = STANDARD_HEADERS.find(sh => sh.toLowerCase() === cleanKey);
      if (matchedStandard) {
        mappedKeys[matchedStandard] = key;
      }
    }
  });

  // Process rows
  return rawRows.map((row, idx) => {
    const cleanRow = {};
    
    // Map existing columns
    STANDARD_HEADERS.forEach(header => {
      const originalKey = mappedKeys[header];
      if (originalKey !== undefined) {
        cleanRow[header] = row[originalKey];
      } else {
        cleanRow[header] = '';
      }
    });

    // Run cleanings
    cleanRow['Order Date'] = normalizeDate(cleanRow['Order Date']);
    cleanRow['Quantity'] = Math.round(normalizeNum(cleanRow['Quantity'])) || 1;
    cleanRow['Unit Price'] = normalizeNum(cleanRow['Unit Price']);
    cleanRow['Revenue'] = normalizeNum(cleanRow['Revenue']);
    cleanRow['Cost'] = normalizeNum(cleanRow['Cost']);
    cleanRow['Profit'] = normalizeNum(cleanRow['Profit']);

    // Auto-fill calculated fields if missing
    if (!cleanRow['Revenue'] && cleanRow['Unit Price'] && cleanRow['Quantity']) {
      cleanRow['Revenue'] = parseFloat((cleanRow['Unit Price'] * cleanRow['Quantity']).toFixed(2));
    }
    if (!cleanRow['Profit'] && cleanRow['Revenue']) {
      if (cleanRow['Cost']) {
        cleanRow['Profit'] = parseFloat((cleanRow['Revenue'] - cleanRow['Cost']).toFixed(2));
      } else {
        // Fallback profit margin 30% if cost is missing
        cleanRow['Cost'] = parseFloat((cleanRow['Revenue'] * 0.7).toFixed(2));
        cleanRow['Profit'] = parseFloat((cleanRow['Revenue'] * 0.3).toFixed(2));
      }
    }
    if (cleanRow['Revenue'] > 0) {
      cleanRow['Margin %'] = parseFloat(((cleanRow['Profit'] / cleanRow['Revenue']) * 100).toFixed(1));
    } else {
      cleanRow['Margin %'] = 0;
    }

    if (!cleanRow['Order ID']) {
      cleanRow['Order ID'] = `ORD-IMPORT-${10000 + idx}`;
    }
    if (!cleanRow['Product Name']) {
      cleanRow['Product Name'] = 'Unknown Product';
    }
    if (!cleanRow['Category']) {
      cleanRow['Category'] = 'Unclassified';
    }
    if (!cleanRow['Region']) {
      cleanRow['Region'] = 'Other';
    }

    return cleanRow;
  });
}

// Parse CSV file asynchronously
export function parseCSV(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true,
      complete: (results) => {
        try {
          const normalized = normalizeRows(results.data);
          resolve(normalized);
        } catch (e) {
          reject(e);
        }
      },
      error: (err) => {
        reject(err);
      }
    });
  });
}

// Parse Excel file asynchronously
export function parseExcel(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        // Convert to JSON
        const rawJson = XLSX.utils.sheet_to_json(worksheet);
        const normalized = normalizeRows(rawJson);
        resolve(normalized);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
}

// Main Filter Function
export function filterData(data, { startDate, endDate, categories, regions, searchQuery }) {
  return data.filter(row => {
    // 1. Date filter
    if (startDate && row['Order Date'] < startDate) return false;
    if (endDate && row['Order Date'] > endDate) return false;
    
    // 2. Category filter
    if (categories && categories.length > 0) {
      if (!categories.includes(row['Category'])) return false;
    }

    // 3. Region filter
    if (regions && regions.length > 0) {
      if (!regions.includes(row['Region'])) return false;
    }

    // 4. Search query
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match = 
        row['Product Name'].toLowerCase().includes(q) ||
        row['Order ID'].toLowerCase().includes(q) ||
        row['Category'].toLowerCase().includes(q) ||
        (row['Sub-Category'] && row['Sub-Category'].toLowerCase().includes(q)) ||
        (row['Country'] && row['Country'].toLowerCase().includes(q)) ||
        (row['Customer ID'] && row['Customer ID'].toLowerCase().includes(q));
      if (!match) return false;
    }

    return true;
  });
}

// Aggregation: Group by Date (Daily, Weekly, Monthly)
export function aggregateTimeline(data, period = 'monthly') {
  const groups = {};
  
  data.forEach(row => {
    const dateStr = row['Order Date'];
    if (!dateStr) return;
    
    let key;
    if (period === 'daily') {
      key = dateStr;
    } else if (period === 'weekly') {
      // Find Sunday of that week
      const date = new Date(dateStr);
      const day = date.getDay();
      const diff = date.getDate() - day;
      const sunday = new Date(date.setDate(diff));
      key = sunday.toISOString().split('T')[0];
    } else {
      // Monthly: YYYY-MM
      key = dateStr.substring(0, 7);
    }
    
    if (!groups[key]) {
      groups[key] = { revenue: 0, profit: 0, units: 0 };
    }
    groups[key].revenue += row['Revenue'];
    groups[key].profit += row['Profit'];
    groups[key].units += row['Quantity'];
  });

  // Sort keys chronologically
  return Object.keys(groups)
    .sort()
    .map(key => ({
      label: key,
      revenue: parseFloat(groups[key].revenue.toFixed(2)),
      profit: parseFloat(groups[key].profit.toFixed(2)),
      units: groups[key].units
    }));
}

// Aggregation: Group by Category
export function aggregateCategory(data) {
  const groups = {};
  data.forEach(row => {
    const cat = row['Category'] || 'Unclassified';
    if (!groups[cat]) {
      groups[cat] = { revenue: 0, profit: 0, units: 0 };
    }
    groups[cat].revenue += row['Revenue'];
    groups[cat].profit += row['Profit'];
    groups[cat].units += row['Quantity'];
  });

  return Object.keys(groups).map(cat => ({
    category: cat,
    revenue: parseFloat(groups[cat].revenue.toFixed(2)),
    profit: parseFloat(groups[cat].profit.toFixed(2)),
    units: groups[cat].units
  })).sort((a, b) => b.revenue - a.revenue);
}

// Aggregation: Group by Region
export function aggregateRegion(data) {
  const groups = {};
  data.forEach(row => {
    const reg = row['Region'] || 'Other';
    if (!groups[reg]) {
      groups[reg] = { revenue: 0, profit: 0, units: 0 };
    }
    groups[reg].revenue += row['Revenue'];
    groups[reg].profit += row['Profit'];
    groups[reg].units += row['Quantity'];
  });

  return Object.keys(groups).map(reg => ({
    region: reg,
    revenue: parseFloat(groups[reg].revenue.toFixed(2)),
    profit: parseFloat(groups[reg].profit.toFixed(2)),
    units: groups[reg].units
  })).sort((a, b) => b.revenue - a.revenue);
}

// Aggregation: Top Products
export function aggregateTopProducts(data, limit = 5) {
  const groups = {};
  data.forEach(row => {
    const prod = row['Product Name'] || 'Unknown';
    const cat = row['Category'];
    if (!groups[prod]) {
      groups[prod] = { name: prod, category: cat, revenue: 0, units: 0, profit: 0 };
    }
    groups[prod].revenue += row['Revenue'];
    groups[prod].units += row['Quantity'];
    groups[prod].profit += row['Profit'];
  });

  return Object.values(groups)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit)
    .map(p => ({
      ...p,
      revenue: parseFloat(p.revenue.toFixed(2)),
      profit: parseFloat(p.profit.toFixed(2))
    }));
}

// Aggregation: Group by Payment Method
export function aggregatePaymentMethod(data) {
  const groups = {};
  data.forEach(row => {
    const pm = row['Payment Method'] || 'Unknown';
    if (!groups[pm]) {
      groups[pm] = 0;
    }
    groups[pm] += row['Revenue'];
  });

  return Object.keys(groups).map(pm => ({
    method: pm,
    revenue: parseFloat(groups[pm].toFixed(2))
  })).sort((a, b) => b.revenue - a.revenue);
}
