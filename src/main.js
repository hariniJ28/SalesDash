import './style.css';
import Chart from 'chart.js/auto';
import {
  createIcons,
  DollarSign,
  Award,
  Percent,
  ShoppingCart,
  CreditCard,
  TrendingUp,
  TrendingDown,
  Layers,
  MapPin,
  Search,
  Download,
  Upload,
  RefreshCw,
  Moon,
  Sun,
  ChevronLeft,
  ChevronRight,
  ChevronDown
} from 'lucide';

import { generateSampleData, getCSVTemplate } from './sample-data.js';
import {
  parseCSV,
  parseExcel,
  filterData,
  aggregateTimeline,
  aggregateCategory,
  aggregateRegion,
  aggregateTopProducts,
  aggregatePaymentMethod
} from './data-processor.js';
import { calculateKPIs, generateInsights } from './insights.js';

// ==========================================================================
// STATE MANAGEMENT
// ==========================================================================
let allData = [];
let filteredData = [];

// Filters state
const filters = {
  startDate: '',
  endDate: '',
  categories: [],
  regions: [],
  searchQuery: ''
};

// Pagination and sorting state
const pagination = {
  currentPage: 1,
  pageSize: 25
};
let sortColumn = 'Order Date';
let sortDirection = 'asc'; // 'asc' or 'desc'

// Chart instances
const charts = {
  timeline: null,
  category: null,
  region: null,
  products: null,
  payment: null
};

const sparklines = {
  revenue: null,
  profit: null,
  margin: null,
  orders: null,
  aov: null
};

// UI configuration
let timelinePeriod = 'monthly'; // 'daily', 'weekly', 'monthly'
let timelineChartType = 'line'; // 'line', 'bar'

// ==========================================================================
// THEME COLORS UTILITIES
// ==========================================================================
function getThemeColors() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    text: isDark ? '#9ca3af' : '#475569',
    grid: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)',
    tooltipBg: isDark ? '#1f2937' : '#ffffff',
    tooltipText: isDark ? '#f3f4f6' : '#0f172a',
    tooltipBorder: isDark ? '#374151' : '#e2e8f0',
    primary: '#6366f1',
    success: isDark ? '#10b981' : '#059669',
    warning: isDark ? '#f59e0b' : '#d97706',
    info: isDark ? '#3b82f6' : '#2563eb',
    danger: isDark ? '#ef4444' : '#dc2626'
  };
}

// Set global Chart.js defaults
Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
Chart.defaults.font.size = 11;

// ==========================================================================
// CORE SYSTEM INITIALIZATION
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
  // Setup theme
  initTheme();
  
  // Initialize Lucide Icons
  renderIcons();
  
  // Hook Event Listeners
  setupEventListeners();
  
  // Set default filter date limits to today/range
  // Load sample dataset on first launch
  loadDataset(generateSampleData(), 'sample_business_sales_data.csv', '64 KB');
});

function renderIcons() {
  createIcons({
    icons: {
      DollarSign,
      Award,
      Percent,
      ShoppingCart,
      CreditCard,
      TrendingUp,
      TrendingDown,
      Layers,
      MapPin,
      Search,
      Download,
      Upload,
      RefreshCw,
      Moon,
      Sun,
      ChevronLeft,
      ChevronRight,
      ChevronDown
    }
  });
}

function initTheme() {
  const savedTheme = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
}

function setupEventListeners() {
  // Theme Toggle
  document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);

  // File Upload Handlers
  const uploadZone = document.getElementById('upload-zone');
  const fileInput = document.getElementById('file-input');
  const btnBrowse = document.getElementById('btn-browse-file');

  btnBrowse.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', handleFileSelect);

  // Drag and Drop
  uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadZone.classList.add('dragover');
  });

  uploadZone.addEventListener('dragleave', () => {
    uploadZone.classList.remove('dragover');
  });

  uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
      processUploadedFile(e.dataTransfer.files[0]);
    }
  });

  // Action Buttons
  document.getElementById('btn-load-sample').addEventListener('click', () => {
    loadDataset(generateSampleData(), 'sample_business_sales_data.csv', '64 KB');
  });

  document.getElementById('btn-download-template').addEventListener('click', downloadCSVTemplate);
  document.getElementById('btn-remove-file').addEventListener('click', removeUploadedFile);
  document.getElementById('btn-reset-filters').addEventListener('click', resetFilters);
  document.getElementById('btn-export-csv').addEventListener('click', exportFilteredCSV);

  // Filters Event Listeners
  document.getElementById('filter-start-date').addEventListener('change', (e) => {
    filters.startDate = e.target.value;
    onFiltersUpdated();
  });
  document.getElementById('filter-end-date').addEventListener('change', (e) => {
    filters.endDate = e.target.value;
    onFiltersUpdated();
  });

  // Table Search and Pagination
  document.getElementById('table-search').addEventListener('input', (e) => {
    filters.searchQuery = e.target.value;
    pagination.currentPage = 1;
    onFiltersUpdated();
  });

  document.getElementById('pagination-size-select').addEventListener('change', (e) => {
    pagination.pageSize = parseInt(e.target.value, 10);
    pagination.currentPage = 1;
    renderTable();
  });

  document.getElementById('btn-prev-page').addEventListener('click', () => {
    if (pagination.currentPage > 1) {
      pagination.currentPage--;
      renderTable();
    }
  });

  document.getElementById('btn-next-page').addEventListener('click', () => {
    const totalPages = Math.ceil(filteredData.length / pagination.pageSize);
    if (pagination.currentPage < totalPages) {
      pagination.currentPage++;
      renderTable();
    }
  });

  // Table Sorting
  const headers = document.querySelectorAll('.data-table th[data-sort]');
  headers.forEach(header => {
    header.addEventListener('click', () => {
      const col = header.getAttribute('data-sort');
      if (sortColumn === col) {
        sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        sortColumn = col;
        sortDirection = 'asc';
      }
      renderTable();
    });
  });

  // Segmented Timeline Period Controls
  document.querySelectorAll('#trend-time-segment .segmented-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelector('#trend-time-segment .active').classList.remove('active');
      btn.classList.add('active');
      timelinePeriod = btn.getAttribute('data-period');
      updateTimelineChart();
    });
  });

  // Segmented Timeline Chart Type Controls
  document.querySelectorAll('#trend-type-segment .segmented-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelector('#trend-type-segment .active').classList.remove('active');
      btn.classList.add('active');
      timelineChartType = btn.getAttribute('data-chart');
      renderTimelineChart(); // Re-render entirely to change chart structure from line to bar
    });
  });
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme');
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);
  
  // Re-render chart components to pick up new grid/font colors
  updateAllChartsTheme();
}

function updateAllChartsTheme() {
  const colors = getThemeColors();

  // Apply colors to static chart structures and trigger updates
  const chartInstances = [charts.timeline, charts.category, charts.region, charts.products, charts.payment];
  chartInstances.forEach(c => {
    if (!c) return;
    
    // Update scales if they exist
    if (c.options.scales) {
      if (c.options.scales.x) {
        c.options.scales.x.grid.color = colors.grid;
        c.options.scales.x.ticks.color = colors.text;
      }
      if (c.options.scales.y) {
        c.options.scales.y.grid.color = colors.grid;
        c.options.scales.y.ticks.color = colors.text;
      }
      if (c.options.scales.r) {
        c.options.scales.r.grid.color = colors.grid;
        c.options.scales.r.angleLines.color = colors.grid;
        c.options.scales.r.pointLabels.color = colors.text;
        c.options.scales.r.ticks.color = colors.text;
        c.options.scales.r.ticks.backdropColor = 'transparent';
      }
    }
    
    // Update legends
    if (c.options.plugins && c.options.plugins.legend) {
      c.options.plugins.legend.labels.color = colors.text;
    }
    
    c.update();
  });
}

// ==========================================================================
// FILE HANDLERS & UPLOAD LOADING
// ==========================================================================
function handleFileSelect(e) {
  if (e.target.files.length > 0) {
    processUploadedFile(e.target.files[0]);
  }
}

function processUploadedFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const formatSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const name = file.name;
  const size = formatSize(file.size);

  if (ext === 'csv') {
    parseCSV(file)
      .then(data => loadDataset(data, name, size))
      .catch(err => {
        alert('Error parsing CSV file: ' + err.message);
        console.error(err);
      });
  } else if (ext === 'xlsx' || ext === 'xls') {
    parseExcel(file)
      .then(data => loadDataset(data, name, size))
      .catch(err => {
        alert('Error parsing Excel file: ' + err.message);
        console.error(err);
      });
  } else {
    alert('Unsupported file format. Please upload CSV or Excel (.xlsx, .xls) files.');
  }
}

function loadDataset(data, name, size) {
  allData = data;
  filteredData = [...allData];

  // Show uploaded file detail box
  const isSample = name.includes('sample_business');
  const infoBox = document.getElementById('file-info-box');
  const loadedName = document.getElementById('loaded-file-name');
  const loadedSize = document.getElementById('loaded-file-size');

  if (isSample) {
    infoBox.classList.add('hidden');
    document.getElementById('data-period-summary').textContent = 'Showing insights from preloaded sample business dataset';
  } else {
    infoBox.classList.remove('hidden');
    loadedName.textContent = name;
    loadedSize.textContent = size;
    document.getElementById('data-period-summary').textContent = `Showing insights from uploaded file: ${name}`;
  }

  // Find date range boundaries
  if (allData.length > 0) {
    const dates = allData.map(d => d['Order Date']).filter(Boolean).sort();
    if (dates.length > 0) {
      document.getElementById('filter-start-date').min = dates[0];
      document.getElementById('filter-start-date').max = dates[dates.length - 1];
      document.getElementById('filter-end-date').min = dates[0];
      document.getElementById('filter-end-date').max = dates[dates.length - 1];
      
      // Default set date inputs
      filters.startDate = dates[0];
      filters.endDate = dates[dates.length - 1];
      document.getElementById('filter-start-date').value = dates[0];
      document.getElementById('filter-end-date').value = dates[dates.length - 1];
    }
  }

  // Populate dynamic category & region checkboxes in sidebar
  populateFiltersSidebar();

  // Reset filter values (checkbox lists state)
  filters.categories = [];
  filters.regions = [];
  filters.searchQuery = '';
  document.getElementById('table-search').value = '';
  pagination.currentPage = 1;

  // Run update pipeline
  applyCurrentFiltersAndRender();
}

function removeUploadedFile() {
  document.getElementById('file-input').value = '';
  // Revert back to sample dataset
  loadDataset(generateSampleData(), 'sample_business_sales_data.csv', '64 KB');
}

function downloadCSVTemplate() {
  const csvContent = getCSVTemplate();
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'sales_data_template.csv');
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ==========================================================================
// FILTERS PIPELINE & SIDEBAR RENDER
// ==========================================================================
function populateFiltersSidebar() {
  // Extract unique lists
  const categories = [...new Set(allData.map(d => d['Category']))].filter(Boolean).sort();
  const regions = [...new Set(allData.map(d => d['Region']))].filter(Boolean).sort();

  const catContainer = document.getElementById('filter-categories-list');
  catContainer.innerHTML = '';
  categories.forEach(cat => {
    const item = document.createElement('label');
    item.className = 'checkbox-item';
    item.innerHTML = `<input type="checkbox" value="${cat}" class="cat-filter-checkbox" /> ${cat}`;
    item.querySelector('input').addEventListener('change', handleCategoryFilterChange);
    catContainer.appendChild(item);
  });

  const regContainer = document.getElementById('filter-regions-list');
  regContainer.innerHTML = '';
  regions.forEach(reg => {
    const item = document.createElement('label');
    item.className = 'checkbox-item';
    item.innerHTML = `<input type="checkbox" value="${reg}" class="reg-filter-checkbox" /> ${reg}`;
    item.querySelector('input').addEventListener('change', handleRegionFilterChange);
    regContainer.appendChild(item);
  });
}

function handleCategoryFilterChange() {
  const checkboxes = document.querySelectorAll('.cat-filter-checkbox');
  filters.categories = Array.from(checkboxes)
    .filter(cb => cb.checked)
    .map(cb => cb.value);
  onFiltersUpdated();
}

function handleRegionFilterChange() {
  const checkboxes = document.querySelectorAll('.reg-filter-checkbox');
  filters.regions = Array.from(checkboxes)
    .filter(cb => cb.checked)
    .map(cb => cb.value);
  onFiltersUpdated();
}

function onFiltersUpdated() {
  pagination.currentPage = 1;
  applyCurrentFiltersAndRender();
}

function applyCurrentFiltersAndRender() {
  filteredData = filterData(allData, filters);
  
  // Calculate dynamic summaries
  updateSummaryPeriodText();

  // Render KPIs
  renderKPIs();
  
  // Render Charts
  renderAllCharts();
  
  // Render AI insights
  renderAIInsights();

  // Render Data Table
  renderTable();
}

function updateSummaryPeriodText() {
  const periodText = document.getElementById('data-period-summary');
  const count = filteredData.length;
  const total = allData.length;
  
  if (count === total) {
    periodText.textContent = `Showing all ${total.toLocaleString()} transactions (${filters.startDate} to ${filters.endDate})`;
  } else {
    periodText.textContent = `Showing ${count.toLocaleString()} of ${total.toLocaleString()} transactions matches (${filters.startDate} to ${filters.endDate})`;
  }
}

function resetFilters() {
  // Clear checkboxes
  document.querySelectorAll('.cat-filter-checkbox').forEach(cb => cb.checked = false);
  document.querySelectorAll('.reg-filter-checkbox').forEach(cb => cb.checked = false);
  
  // Reset date limits
  if (allData.length > 0) {
    const dates = allData.map(d => d['Order Date']).filter(Boolean).sort();
    if (dates.length > 0) {
      filters.startDate = dates[0];
      filters.endDate = dates[dates.length - 1];
      document.getElementById('filter-start-date').value = dates[0];
      document.getElementById('filter-end-date').value = dates[dates.length - 1];
    }
  }

  filters.categories = [];
  filters.regions = [];
  filters.searchQuery = '';
  document.getElementById('table-search').value = '';
  
  onFiltersUpdated();
}

// ==========================================================================
// RENDER KPIS & BACKGROUND SPARKLINES
// ==========================================================================
function renderKPIs() {
  const metrics = calculateKPIs(filteredData);
  
  const formatCur = (val) => '$' + val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const formatCompactCur = (val) => {
    if (val >= 1000000) return '$' + (val / 1000000).toFixed(2) + 'M';
    if (val >= 1000) return '$' + (val / 1000).toFixed(1) + 'K';
    return formatCur(val);
  };
  
  // 1. Revenue
  document.getElementById('kpi-revenue-val').textContent = formatCompactCur(metrics.revenue);
  document.getElementById('kpi-revenue-val').title = formatCur(metrics.revenue);
  renderDeltaBadge('kpi-revenue-trend', metrics.revenueDelta);

  // 2. Profit
  document.getElementById('kpi-profit-val').textContent = formatCompactCur(metrics.profit);
  document.getElementById('kpi-profit-val').title = formatCur(metrics.profit);
  renderDeltaBadge('kpi-profit-trend', metrics.profitDelta);

  // 3. Margin
  document.getElementById('kpi-margin-val').textContent = metrics.margin.toFixed(1) + '%';
  renderDeltaBadge('kpi-margin-trend', metrics.marginDelta, true); // Basis point diff (flat subtraction)

  // 4. Orders
  document.getElementById('kpi-orders-val').textContent = metrics.orders.toLocaleString();
  renderDeltaBadge('kpi-orders-trend', metrics.ordersDelta);

  // 5. AOV
  document.getElementById('kpi-aov-val').textContent = formatCur(metrics.aov);
  renderDeltaBadge('kpi-aov-trend', metrics.aovDelta);

  // Draw background Sparklines
  drawSparklines(filteredData);
}

function renderDeltaBadge(elemId, delta, isBps = false) {
  const el = document.getElementById(elemId);
  el.className = 'kpi-trend';
  
  let arrow = '↔';
  if (delta > 0) {
    arrow = '↑';
    el.classList.add('trend-up');
  } else if (delta < 0) {
    arrow = '↓';
    el.classList.add('trend-down');
  } else {
    el.classList.add('trend-flat');
  }
  
  const label = isBps ? 'bps' : '%';
  el.textContent = `${arrow} ${Math.abs(delta).toFixed(1)}${label}`;
}

function drawSparklines(data) {
  // Aggregate data timeline on daily basis to render smooth spark lines
  const dailyData = aggregateTimeline(data, 'daily');
  
  // Extract values
  const revs = dailyData.map(d => d.revenue);
  const profs = dailyData.map(d => d.profit);
  const units = dailyData.map(d => d.units);
  
  // Fill rates for sparklines
  const fillSparkline = (canvasId, sparkKey, dataset, color) => {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    if (sparklines[sparkKey]) {
      sparklines[sparkKey].destroy();
    }

    // Handle empty data state
    const dataPoints = dataset.length > 0 ? dataset : [0, 0, 0, 0, 0];
    const labelPoints = dataPoints.map((_, idx) => idx);

    const ctx = canvas.getContext('2d');
    
    // Create soft background gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, 40);
    gradient.addColorStop(0, color + '25');
    gradient.addColorStop(1, color + '00');

    sparklines[sparkKey] = new Chart(canvas, {
      type: 'line',
      data: {
        labels: labelPoints,
        datasets: [{
          data: dataPoints,
          borderColor: color,
          borderWidth: 1.5,
          pointRadius: 0,
          pointHoverRadius: 0,
          fill: true,
          backgroundColor: gradient,
          tension: 0.4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { enabled: false }
        },
        scales: {
          x: { display: false },
          y: { display: false }
        }
      }
    });
  };

  const themeColors = getThemeColors();
  fillSparkline('sparkline-revenue', 'revenue', revs, themeColors.primary);
  fillSparkline('sparkline-profit', 'profit', profs, themeColors.success);
  
  // Margin Sparkline (Moving Average of margin)
  const margins = dailyData.map(d => d.revenue > 0 ? (d.profit / d.revenue) * 100 : 0);
  fillSparkline('sparkline-margin', 'margin', margins, themeColors.warning);
  
  // Transaction orders count sparkline
  const ordersDaily = [];
  const ordersSet = {};
  data.forEach(row => {
    const d = row['Order Date'];
    if (!ordersSet[d]) ordersSet[d] = new Set();
    ordersSet[d].add(row['Order ID']);
  });
  Object.keys(ordersSet).sort().forEach(date => {
    ordersDaily.push(ordersSet[date].size);
  });
  fillSparkline('sparkline-orders', 'orders', ordersDaily, themeColors.info);

  // AOV sparkline
  const aovs = dailyData.map((d, idx) => {
    const oCount = ordersDaily[idx] || 1;
    return d.revenue / oCount;
  });
  fillSparkline('sparkline-aov', 'aov', aovs, themeColors.danger);
}

// ==========================================================================
// VISUALIZATIONS & PLOTTING WITH CHART.JS
// ==========================================================================
function renderAllCharts() {
  renderTimelineChart();
  renderCategoryChart();
  renderRegionChart();
  renderProductsChart();
  renderPaymentChart();
}

// 1. REVENUE & PROFIT TIMELINE TREND
function renderTimelineChart() {
  const canvas = document.getElementById('chart-revenue-trend');
  if (!canvas) return;

  if (charts.timeline) {
    charts.timeline.destroy();
  }

  const timelineData = aggregateTimeline(filteredData, timelinePeriod);
  const labels = timelineData.map(d => d.label);
  const revenues = timelineData.map(d => d.revenue);
  const profits = timelineData.map(d => d.profit);

  const colors = getThemeColors();

  charts.timeline = new Chart(canvas, {
    type: timelineChartType,
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Revenue',
          data: revenues,
          backgroundColor: colors.primary + '30',
          borderColor: colors.primary,
          borderWidth: timelineChartType === 'line' ? 2.5 : 1,
          borderRadius: timelineChartType === 'bar' ? 4 : 0,
          fill: timelineChartType === 'line',
          tension: 0.35,
          order: 1
        },
        {
          label: 'Net Profit',
          data: profits,
          backgroundColor: colors.success + '40',
          borderColor: colors.success,
          borderWidth: timelineChartType === 'line' ? 2 : 1,
          borderRadius: timelineChartType === 'bar' ? 4 : 0,
          type: timelineChartType, // Matches base type
          fill: timelineChartType === 'line',
          tension: 0.35,
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: { color: colors.text }
        },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          borderColor: colors.tooltipBorder,
          borderWidth: 1,
          callbacks: {
            label: function(context) {
              let label = context.dataset.label || '';
              if (label) label += ': ';
              if (context.parsed.y !== null) {
                label += new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(context.parsed.y);
              }
              return label;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { color: colors.grid },
          ticks: { color: colors.text }
        },
        y: {
          grid: { color: colors.grid },
          ticks: {
            color: colors.text,
            callback: function(value) {
              if (value >= 1000000) return '$' + (value / 1000000).toFixed(1) + 'M';
              if (value >= 1000) return '$' + (value / 1000).toFixed(0) + 'K';
              return '$' + value;
            }
          }
        }
      }
    }
  });
}

function updateTimelineChart() {
  const timelineData = aggregateTimeline(filteredData, timelinePeriod);
  
  if (charts.timeline) {
    charts.timeline.data.labels = timelineData.map(d => d.label);
    charts.timeline.data.datasets[0].data = timelineData.map(d => d.revenue);
    charts.timeline.data.datasets[1].data = timelineData.map(d => d.profit);
    charts.timeline.update();
  }
}

// 2. CATEGORY BREAKDOWN (DOUGHNUT)
function renderCategoryChart() {
  const canvas = document.getElementById('chart-category-pie');
  if (!canvas) return;

  if (charts.category) {
    charts.category.destroy();
  }

  const catData = aggregateCategory(filteredData);
  const labels = catData.map(d => d.category);
  const revenues = catData.map(d => d.revenue);

  const colors = getThemeColors();
  
  // Custom palette for doughnut
  const palette = [
    '#6366f1', // Indigo
    '#10b981', // Emerald
    '#f59e0b', // Amber
    '#3b82f6', // Blue
    '#ec4899', // Pink
    '#8b5cf6', // Violet
    '#14b8a6'  // Teal
  ];

  charts.category = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: revenues,
        backgroundColor: palette,
        borderWidth: 2,
        borderColor: colors.tooltipBg
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '65%',
      plugins: {
        legend: {
          display: true,
          position: 'right',
          labels: { color: colors.text, boxWidth: 12 }
        },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          borderColor: colors.tooltipBorder,
          borderWidth: 1,
          callbacks: {
            label: function(context) {
              const total = context.dataset.data.reduce((sum, val) => sum + val, 0);
              const val = context.raw;
              const percent = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
              const formattedVal = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(val);
              return `${context.label}: ${formattedVal} (${percent}%)`;
            }
          }
        }
      }
    }
  });
}

// 3. REGIONAL BREAKDOWN (VERTICAL BAR)
function renderRegionChart() {
  const canvas = document.getElementById('chart-region-bar');
  if (!canvas) return;

  if (charts.region) {
    charts.region.destroy();
  }

  const regData = aggregateRegion(filteredData);
  const labels = regData.map(d => d.region);
  const revenues = regData.map(d => d.revenue);
  const profits = regData.map(d => d.profit);

  const colors = getThemeColors();

  charts.region = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Revenue',
          data: revenues,
          backgroundColor: colors.primary,
          borderRadius: 4
        },
        {
          label: 'Profit',
          data: profits,
          backgroundColor: colors.success,
          borderRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          labels: { color: colors.text }
        },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          borderColor: colors.tooltipBorder,
          borderWidth: 1
        }
      },
      scales: {
        x: {
          grid: { color: colors.grid },
          ticks: { color: colors.text }
        },
        y: {
          grid: { color: colors.grid },
          ticks: {
            color: colors.text,
            callback: value => '$' + (value >= 1000 ? (value / 1000).toFixed(0) + 'K' : value)
          }
        }
      }
    }
  });
}

// 4. TOP PRODUCTS (HORIZONTAL BAR)
function renderProductsChart() {
  const canvas = document.getElementById('chart-products-bar');
  if (!canvas) return;

  if (charts.products) {
    charts.products.destroy();
  }

  const prodData = aggregateTopProducts(filteredData, 5);
  const labels = prodData.map(d => d.name);
  const revenues = prodData.map(d => d.revenue);

  const colors = getThemeColors();

  charts.products = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Revenue',
        data: revenues,
        backgroundColor: colors.info + 'c0',
        borderRadius: 4,
        barThickness: 16
      }]
    },
    options: {
      indexAxis: 'y', // Makes it horizontal
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          borderColor: colors.tooltipBorder,
          borderWidth: 1
        }
      },
      scales: {
        x: {
          grid: { color: colors.grid },
          ticks: {
            color: colors.text,
            callback: value => '$' + (value >= 1000 ? (value / 1000).toFixed(0) + 'K' : value)
          }
        },
        y: {
          grid: { display: false },
          ticks: {
            color: colors.text,
            // Truncate long product names
            callback: function(val, idx) {
              const label = this.getLabelForValue(idx);
              return label.length > 18 ? label.substring(0, 16) + '...' : label;
            }
          }
        }
      }
    }
  });
}

// 5. PAYMENT METHODS MIX (POLAR AREA)
function renderPaymentChart() {
  const canvas = document.getElementById('chart-payment-polar');
  if (!canvas) return;

  if (charts.payment) {
    charts.payment.destroy();
  }

  const pmData = aggregatePaymentMethod(filteredData);
  const labels = pmData.map(d => d.method);
  const revenues = pmData.map(d => d.revenue);

  const colors = getThemeColors();
  const palette = [
    '#3b82f6', // Blue
    '#10b981', // Emerald
    '#f59e0b', // Amber
    '#ef4444'  // Red
  ];

  charts.payment = new Chart(canvas, {
    type: 'polarArea',
    data: {
      labels: labels,
      datasets: [{
        data: revenues,
        backgroundColor: palette.map(c => c + '30'),
        borderColor: palette,
        borderWidth: 1.5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: 'right',
          labels: { color: colors.text, boxWidth: 12 }
        },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          borderColor: colors.tooltipBorder,
          borderWidth: 1
        }
      },
      scales: {
        r: {
          grid: { color: colors.grid },
          angleLines: { color: colors.grid },
          pointLabels: { color: colors.text },
          ticks: {
            color: colors.text,
            backdropColor: 'transparent',
            callback: value => '$' + (value >= 1000 ? (value / 1000).toFixed(0) + 'K' : value)
          }
        }
      }
    }
  });
}

// ==========================================================================
// RENDER AI INSIGHTS CARDS
// ==========================================================================
function renderAIInsights() {
  const container = document.getElementById('insights-container');
  if (!container) return;

  const insightsList = generateInsights(filteredData);
  container.innerHTML = '';

  if (insightsList.length === 0) {
    container.innerHTML = `
      <div class="insight-card stability" style="grid-column: 1 / -1; align-items: center; justify-content: center; padding: 24px;">
        <span class="insight-text" style="text-align: center;">No significant anomalies or warnings detected in current subset. All indicators are standard.</span>
      </div>
    `;
    return;
  }

  // Map icon strings to Lucide tags
  const iconMap = {
    'growth': 'trending-up',
    'decline': 'trending-down',
    'neutral': 'chevron-right',
    'category': 'layers',
    'margin': 'percent',
    'warning': 'award', // Re-use standard icon safely
    'stability': 'award',
    'region': 'map-pin'
  };

  insightsList.forEach(ins => {
    const card = document.createElement('div');
    card.className = `insight-card ${ins.type || 'stability'}`;
    
    const iconName = iconMap[ins.type] || 'award';
    
    // Renders the bold formatting inside markdown text
    const textHtml = ins.text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

    card.innerHTML = `
      <div class="insight-title">
        <i data-lucide="${iconName}"></i>
        <span>${ins.title}</span>
      </div>
      <p class="insight-text">${textHtml}</p>
    `;
    
    container.appendChild(card);
  });

  // Re-run icons render for the new dynamic tags
  renderIcons();
}

// ==========================================================================
// RAW TRANSACTIONS TABLE MECHANICS
// ==========================================================================
function renderTable() {
  const tbody = document.getElementById('table-body');
  if (!tbody) return;

  tbody.innerHTML = '';

  // Sort current filteredData subset
  const sorted = [...filteredData].sort((a, b) => {
    let valA = a[sortColumn];
    let valB = b[sortColumn];

    // Standardize comparison for strings/numbers
    if (typeof valA === 'string') valA = valA.toLowerCase();
    if (typeof valB === 'string') valB = valB.toLowerCase();

    if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
    if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  // Pagination bounds
  const totalItems = sorted.length;
  const totalPages = Math.ceil(totalItems / pagination.pageSize) || 1;
  
  if (pagination.currentPage > totalPages) {
    pagination.currentPage = totalPages;
  }

  const startIndex = (pagination.currentPage - 1) * pagination.pageSize;
  const endIndex = Math.min(startIndex + pagination.pageSize, totalItems);
  const paginatedRows = sorted.slice(startIndex, endIndex);

  // Render text counts
  document.getElementById('table-total-count').textContent = 
    totalItems === 0 
      ? 'No matching records' 
      : `Showing ${startIndex + 1}-${endIndex} of ${totalItems.toLocaleString()} records`;

  document.getElementById('pagination-info-text').textContent = `Page ${pagination.currentPage} of ${totalPages}`;

  // Disable / Enable pagination buttons
  document.getElementById('btn-prev-page').disabled = (pagination.currentPage === 1);
  document.getElementById('btn-next-page').disabled = (pagination.currentPage === totalPages);

  // Apply sorting indicator visually to headers
  const headers = document.querySelectorAll('.data-table th[data-sort]');
  headers.forEach(h => {
    h.className = ''; // Reset active classes
    const icon = h.querySelector('.sort-icon');
    if (h.getAttribute('data-sort') === sortColumn) {
      h.classList.add('active-sort');
      icon.innerHTML = sortDirection === 'asc' ? '&darr;' : '&uarr;';
    } else {
      icon.innerHTML = '&uarr;&darr;';
    }
  });

  if (paginatedRows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 32px; color: var(--color-text-muted);">No records found matching filters or search queries.</td></tr>`;
    return;
  }

  const formatCur = (val) => '$' + val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  paginatedRows.forEach(row => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-family: monospace; font-weight:600;">${row['Order ID']}</td>
      <td>${row['Order Date']}</td>
      <td style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${row['Product Name']}">${row['Product Name']}</td>
      <td>${row['Category']}</td>
      <td class="numeric">${row['Quantity']}</td>
      <td class="numeric" style="font-weight:600; color: var(--color-text-primary);">${formatCur(row['Revenue'])}</td>
      <td class="numeric" style="color: ${row['Profit'] >= 0 ? 'var(--color-success)' : 'var(--color-danger)'};">${formatCur(row['Profit'])}</td>
      <td><span style="font-size:11px; font-weight:600; padding:2px 6px; border-radius:4px; background-color: var(--color-surface-hover);">${row['Region']}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

// ==========================================================================
// DATA EXPORTING UTILITY (CSV BUILDER)
// ==========================================================================
function exportFilteredCSV() {
  if (filteredData.length === 0) {
    alert('No data available to export.');
    return;
  }

  const headers = Object.keys(filteredData[0]);
  const csvRows = [headers.join(',')];
  
  for (const row of filteredData) {
    const values = headers.map(header => {
      const val = row[header];
      if (typeof val === 'string' && val.includes(',')) {
        return `"${val}"`;
      }
      return val;
    });
    csvRows.push(values.join(','));
  }

  const csvContent = csvRows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  
  // Format current date for file name
  const today = new Date().toISOString().split('T')[0];
  
  link.setAttribute('href', url);
  link.setAttribute('download', `salespulse_export_${today}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
