export function calculateKPIs(data) {
  if (!data || data.length === 0) {
    return {
      revenue: 0, revenueDelta: 0,
      profit: 0, profitDelta: 0,
      margin: 0, marginDelta: 0,
      units: 0, unitsDelta: 0,
      orders: 0, ordersDelta: 0,
      aov: 0, aovDelta: 0
    };
  }

  // Sort chronologically to split into first half and second half
  const sortedData = [...data].sort((a, b) => new Date(a['Order Date']) - new Date(b['Order Date']));
  const midpoint = Math.floor(sortedData.length / 2);
  const firstHalf = sortedData.slice(0, midpoint);
  const secondHalf = sortedData.slice(midpoint);

  const stats = (dataset) => {
    if (dataset.length === 0) {
      return { revenue: 0, profit: 0, units: 0, orders: 0, aov: 0, margin: 0 };
    }
    let rev = 0, prof = 0, units = 0;
    const orderIds = new Set();
    dataset.forEach(row => {
      rev += row['Revenue'];
      prof += row['Profit'];
      units += row['Quantity'];
      orderIds.add(row['Order ID']);
    });
    const orders = orderIds.size || 1;
    return {
      revenue: rev,
      profit: prof,
      units: units,
      orders: orders,
      aov: rev / orders,
      margin: rev > 0 ? (prof / rev) * 100 : 0
    };
  };

  const totalStats = stats(sortedData);
  const h1 = stats(firstHalf);
  const h2 = stats(secondHalf);

  const getDelta = (current, previous) => {
    if (previous === 0) return 0;
    return parseFloat((((current - previous) / previous) * 100).toFixed(1));
  };

  return {
    revenue: totalStats.revenue,
    revenueDelta: getDelta(h2.revenue, h1.revenue),
    
    profit: totalStats.profit,
    profitDelta: getDelta(h2.profit, h1.profit),
    
    margin: totalStats.margin,
    marginDelta: parseFloat((h2.margin - h1.margin).toFixed(1)), // Simple subtraction for basis points change
    
    units: totalStats.units,
    unitsDelta: getDelta(h2.units, h1.units),
    
    orders: totalStats.orders,
    ordersDelta: getDelta(h2.orders, h1.orders),
    
    aov: totalStats.aov,
    aovDelta: getDelta(h2.aov, h1.aov)
  };
}

export function generateInsights(data) {
  if (!data || data.length === 0) {
    return ['No data available. Please upload a CSV/Excel file or load the sample dataset.'];
  }

  const insights = [];

  // Helper 1: Category performance
  const categories = {};
  let totalRevenue = 0;
  let totalProfit = 0;
  
  // Helper 2: Product performance (for Pareto rule check)
  const products = {};

  // Helper 3: Regional performance
  const regions = {};

  data.forEach(row => {
    const cat = row['Category'];
    const prod = row['Product Name'];
    const reg = row['Region'];
    const rev = row['Revenue'];
    const prof = row['Profit'];

    totalRevenue += rev;
    totalProfit += prof;

    // Categories roll-up
    if (!categories[cat]) categories[cat] = { revenue: 0, profit: 0 };
    categories[cat].revenue += rev;
    categories[cat].profit += prof;

    // Products roll-up
    if (!products[prod]) products[prod] = 0;
    products[prod] += rev;

    // Regions roll-up
    if (!regions[reg]) regions[reg] = { revenue: 0, profit: 0 };
    regions[reg].revenue += rev;
    regions[reg].profit += prof;
  });

  // 1. Growth/Trend Insight (Splitting chronological halves)
  const sortedData = [...data].sort((a, b) => new Date(a['Order Date']) - new Date(b['Order Date']));
  const midpoint = Math.floor(sortedData.length / 2);
  const firstHalfRev = sortedData.slice(0, midpoint).reduce((sum, r) => sum + r['Revenue'], 0);
  const secondHalfRev = sortedData.slice(midpoint).reduce((sum, r) => sum + r['Revenue'], 0);
  
  if (firstHalfRev > 0) {
    const growth = ((secondHalfRev - firstHalfRev) / firstHalfRev) * 100;
    if (growth > 5) {
      insights.push({
        type: 'growth',
        title: 'Strong Upward Sales Momentum',
        text: `Sales in the latter half of the active date range grew by **${growth.toFixed(1)}%** compared to the first half. This suggests positive demand trends or successful sales activities.`,
        priority: 'high'
      });
    } else if (growth < -5) {
      insights.push({
        type: 'decline',
        title: 'Sales Contraction Warning',
        text: `Sales in the latter half declined by **${Math.abs(growth).toFixed(1)}%**. Analyze if seasonal effects, supply constraints, or reduced marketing spending contributed to this drop.`,
        priority: 'high'
      });
    } else {
      insights.push({
        type: 'neutral',
        title: 'Stable Revenue Performance',
        text: `Revenue remained steady, with a modest change of **${growth.toFixed(1)}%** between the first and second halves of the selected period.`,
        priority: 'medium'
      });
    }
  }

  // 2. Category Share Leader
  const sortedCats = Object.keys(categories).map(cat => ({
    name: cat,
    revenue: categories[cat].revenue,
    profit: categories[cat].profit,
    margin: (categories[cat].profit / categories[cat].revenue) * 100
  })).sort((a, b) => b.revenue - a.revenue);

  if (sortedCats.length > 0) {
    const topCat = sortedCats[0];
    const topShare = (topCat.revenue / totalRevenue) * 100;
    insights.push({
      type: 'category',
      title: `Dominant Category: ${topCat.name}`,
      text: `**${topCat.name}** is your primary driver, generating **${topShare.toFixed(1)}%** of total revenue ($${topCat.revenue.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}).`,
      priority: 'high'
    });

    // Highest Margin Category (if not the same as top revenue)
    const sortedMarginCats = [...sortedCats].sort((a, b) => b.margin - a.margin);
    const highMarginCat = sortedMarginCats[0];
    if (highMarginCat.name !== topCat.name && highMarginCat.margin > topCat.margin + 5) {
      insights.push({
        type: 'margin',
        title: `High Profitability in ${highMarginCat.name}`,
        text: `While generating less revenue, **${highMarginCat.name}** achieves the highest profit margin of **${highMarginCat.margin.toFixed(1)}%** (compared to ${topCat.name}'s ${topCat.margin.toFixed(1)}%). Consider boosting promotions for this category to lift net profit.`,
        priority: 'medium'
      });
    }
  }

  // 3. Pareto Principle (80/20 Rule) Check
  const sortedProds = Object.values(products).sort((a, b) => b - a);
  let accumulatedRevenue = 0;
  let productsNeededFor80 = 0;
  for (let i = 0; i < sortedProds.length; i++) {
    accumulatedRevenue += sortedProds[i];
    productsNeededFor80++;
    if (accumulatedRevenue >= totalRevenue * 0.8) {
      break;
    }
  }
  
  const totalUniqueProducts = Object.keys(products).length;
  if (totalUniqueProducts > 4) {
    const concentrationRatio = (productsNeededFor80 / totalUniqueProducts) * 100;
    if (concentrationRatio <= 25) {
      insights.push({
        type: 'warning',
        title: 'High Product Concentration Risk',
        text: `Just **${productsNeededFor80}** out of **${totalUniqueProducts}** products (**${concentrationRatio.toFixed(1)}%**) generate **80%** of your total revenue. Any supply issues or competition on these top products will heavily impact cashflow.`,
        priority: 'high'
      });
    } else {
      insights.push({
        type: 'stability',
        title: 'Healthy Revenue Distribution',
        text: `Revenue is well-diversified. It takes **${concentrationRatio.toFixed(1)}%** of your product catalog to reach 80% of sales, indicating low reliance on single product lines.`,
        priority: 'medium'
      });
    }
  }

  // 4. Regional Insight
  const sortedRegs = Object.keys(regions).map(reg => ({
    name: reg,
    revenue: regions[reg].revenue,
    profit: regions[reg].profit,
    margin: (regions[reg].profit / regions[reg].revenue) * 100
  })).sort((a, b) => b.revenue - a.revenue);

  if (sortedRegs.length > 1) {
    const topReg = sortedRegs[0];
    const bottomReg = sortedRegs[sortedRegs.length - 1];
    const regDiff = ((topReg.revenue - bottomReg.revenue) / bottomReg.revenue) * 100;
    
    insights.push({
      type: 'region',
      title: `Regional Variance: ${topReg.name} vs ${bottomReg.name}`,
      text: `**${topReg.name}** is the strongest market with $${topReg.revenue.toLocaleString(undefined, {maximumFractionDigits: 0})}. **${bottomReg.name}** lags behind by **${regDiff.toFixed(0)}%** ($${bottomReg.revenue.toLocaleString(undefined, {maximumFractionDigits: 0})}). Target ${bottomReg.name} for local expansion campaigns.`,
      priority: 'medium'
    });
  }

  return insights;
}
