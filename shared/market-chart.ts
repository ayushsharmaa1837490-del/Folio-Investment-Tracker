// Public market context only. No portfolio records or credentials enter this URL.
export function marketChartUrl(symbol: string) {
  if (!/^BSE:[A-Z0-9][A-Z0-9&._-]{0,29}$/.test(symbol))
    throw new Error("Invalid BSE chart symbol.");
  const config = {
    symbols: [[symbol, `${symbol}|1D`]],
    chartOnly: false,
    width: "100%",
    height: "100%",
    locale: "en",
    colorTheme: "light",
    autosize: true,
    showVolume: false,
    showMA: false,
    hideDateRanges: false,
    hideMarketStatus: false,
    hideSymbolLogo: false,
    scalePosition: "right",
    scaleMode: "Normal",
    fontFamily: "Arial, sans-serif",
    fontSize: "12",
    chartType: "area",
    lineWidth: 2,
    lineColor: "#328665",
    topColor: "rgba(145,206,83,0.22)",
    bottomColor: "rgba(145,206,83,0.02)",
  };
  return `https://www.tradingview-widget.com/embed-widget/symbol-overview/?locale=en#${encodeURIComponent(JSON.stringify(config))}`;
}
