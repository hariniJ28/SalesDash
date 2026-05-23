// Seeded random number generator for deterministic sample data
function createRandom(seed) {
  let value = seed;
  return function() {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

export function generateSampleData() {
  const rand = createRandom(42); // Fixed seed for reproducible data
  
  const regions = [
    { name: 'North America', countries: ['United States', 'Canada', 'Mexico'] },
    { name: 'Europe', countries: ['Germany', 'United Kingdom', 'France', 'Italy', 'Spain'] },
    { name: 'Asia-Pacific', countries: ['Japan', 'Australia', 'India', 'Singapore'] },
    { name: 'Latin America', countries: ['Brazil', 'Argentina', 'Chile'] }
  ];

  const paymentMethods = ['Credit Card', 'PayPal', 'Bank Transfer', 'Apple Pay'];

  const products = [
    // Electronics
    { id: 'PROD-ELE-001', name: 'QuantumBook Pro 15', category: 'Electronics', subCategory: 'Laptops', price: 1499.00, cost: 950.00 },
    { id: 'PROD-ELE-002', name: 'SonicWave Noise-Cancelling Headphones', category: 'Electronics', subCategory: 'Audio', price: 299.00, cost: 140.00 },
    { id: 'PROD-ELE-003', name: 'OptiMax 27" 4K Monitor', category: 'Electronics', subCategory: 'Monitors', price: 449.00, cost: 270.00 },
    { id: 'PROD-ELE-004', name: 'AeroCharge Wireless Charger', category: 'Electronics', subCategory: 'Accessories', price: 49.00, cost: 18.00 },
    { id: 'PROD-ELE-005', name: 'VividView WebCam Pro', category: 'Electronics', subCategory: 'Accessories', price: 99.00, cost: 45.00 },
    
    // Furniture
    { id: 'PROD-FUR-001', name: 'ErgoComfort Office Chair', category: 'Furniture', subCategory: 'Chairs', price: 349.00, cost: 180.00 },
    { id: 'PROD-FUR-002', name: 'Vertex Standing Desk', category: 'Furniture', subCategory: 'Desks', price: 599.00, cost: 350.00 },
    { id: 'PROD-FUR-003', name: 'Lumina LED Desk Lamp', category: 'Furniture', subCategory: 'Lighting', price: 79.00, cost: 30.00 },
    
    // Office Supplies
    { id: 'PROD-OFF-001', name: 'EcoWrite Notebook (3-Pack)', category: 'Office Supplies', subCategory: 'Paper', price: 18.00, cost: 6.00 },
    { id: 'PROD-OFF-002', name: 'Signa Gel Pens (Box of 12)', category: 'Office Supplies', subCategory: 'Pens', price: 24.00, cost: 8.00 },
    { id: 'PROD-OFF-003', name: 'MagnaBoard Magnetic Whiteboard', category: 'Office Supplies', subCategory: 'Boards', price: 119.00, cost: 55.00 },
    
    // Accessories
    { id: 'PROD-ACC-001', name: 'Vanguard Tech Backpack', category: 'Accessories', subCategory: 'Bags', price: 129.00, cost: 60.00 },
    { id: 'PROD-ACC-002', name: 'MagSafe Leather Wallet', category: 'Accessories', subCategory: 'Cases', price: 59.00, cost: 22.00 },
    { id: 'PROD-ACC-003', name: 'UltraGlide Leather Desk Mat', category: 'Accessories', subCategory: 'Mats', price: 39.00, cost: 14.00 }
  ];

  const data = [];
  
  // Date configuration: 6 months of data ending near today (Jan 1, 2026 to June 15, 2026)
  const startDate = new Date('2026-01-01');
  const endDate = new Date('2026-06-15');
  const daysDiff = Math.floor((endDate - startDate) / (1000 * 60 * 60 * 24));

  const totalRecords = 600;

  for (let i = 0; i < totalRecords; i++) {
    // Generate dates with a slight clustering towards the weekends and later months (growth trend)
    const progress = i / totalRecords;
    const dateFactor = Math.pow(progress, 1.2); // Slightly back-weighted for growth
    const randomDays = Math.floor(dateFactor * daysDiff);
    const orderDate = new Date(startDate.getTime() + randomDays * 24 * 60 * 60 * 1000);

    // Format date as YYYY-MM-DD
    const yyyy = orderDate.getFullYear();
    const mm = String(orderDate.getMonth() + 1).padStart(2, '0');
    const dd = String(orderDate.getDate()).padStart(2, '0');
    const formattedDate = `${yyyy}-${mm}-${dd}`;

    // Select Product
    const prodIdx = Math.floor(rand() * products.length);
    const product = products[prodIdx];

    // Select Region & Country
    const regIdx = Math.floor(rand() * regions.length);
    const regionObj = regions[regIdx];
    const countryIdx = Math.floor(rand() * regionObj.countries.length);
    const country = regionObj.countries[countryIdx];

    // Quantity (1 to 5, heavier on 1 & 2)
    const qRand = rand();
    let quantity = 1;
    if (qRand > 0.85) quantity = 5;
    else if (qRand > 0.7) quantity = 4;
    else if (qRand > 0.5) quantity = 3;
    else if (qRand > 0.25) quantity = 2;

    // Apply bulk discount factor (up to 10% discount for larger quantities)
    const discount = quantity > 3 ? 0.05 : (quantity > 1 ? 0.02 : 0.0);
    const unitPrice = product.price * (1 - discount);
    
    // Revenue & Costs
    const revenue = parseFloat((unitPrice * quantity).toFixed(2));
    const totalCost = parseFloat((product.cost * quantity).toFixed(2));
    const profit = parseFloat((revenue - totalCost).toFixed(2));
    const marginPercent = parseFloat(((profit / revenue) * 100).toFixed(1));

    // Order Details
    const orderId = `ORD-2026-${10000 + i}`;
    const customerId = `CUST-${1000 + Math.floor(rand() * 400)}`;
    const payment = paymentMethods[Math.floor(rand() * paymentMethods.length)];

    data.push({
      'Order ID': orderId,
      'Order Date': formattedDate,
      'Customer ID': customerId,
      'Product ID': product.id,
      'Product Name': product.name,
      'Category': product.category,
      'Sub-Category': product.subCategory,
      'Unit Price': product.price,
      'Quantity': quantity,
      'Revenue': revenue,
      'Cost': totalCost,
      'Profit': profit,
      'Margin %': marginPercent,
      'Region': regionObj.name,
      'Country': country,
      'Payment Method': payment
    });
  }

  // Sort chronologically
  return data.sort((a, b) => new Date(a['Order Date']) - new Date(b['Order Date']));
}

export function getCSVTemplate() {
  const data = generateSampleData().slice(0, 10);
  const headers = Object.keys(data[0]);
  const csvRows = [headers.join(',')];
  
  for (const row of data) {
    const values = headers.map(header => {
      const val = row[header];
      if (typeof val === 'string' && val.includes(',')) {
        return `"${val}"`;
      }
      return val;
    });
    csvRows.push(values.join(','));
  }
  return csvRows.join('\n');
}
