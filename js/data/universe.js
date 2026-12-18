// Entered from general knowledge. Check against the current NSE and BSE lists before using with real data.
const GROUPS = {
  Bank: 'HDFCBANK:HDFC Bank,ICICIBANK:ICICI Bank,SBIN:State Bank of India,KOTAKBANK:Kotak Mahindra Bank,AXISBANK:Axis Bank,BANKBARODA:Bank of Baroda,PNB:Punjab National Bank,CANBK:Canara Bank,INDUSINDBK:IndusInd Bank,FEDERALBNK:Federal Bank,IDFCFIRSTB:IDFC First Bank,AUBANK:AU Small Finance Bank',
  IT: 'TCS:Tata Consultancy Services,INFY:Infosys,HCLTECH:HCL Technologies,WIPRO:Wipro,TECHM:Tech Mahindra,PERSISTENT:Persistent Systems,COFORGE:Coforge,MPHASIS:Mphasis,OFSS:Oracle Financial Services',
  FMCG: 'HINDUNILVR:Hindustan Unilever,ITC:ITC,NESTLEIND:Nestle India,TATACONSUM:Tata Consumer Products,BRITANNIA:Britannia Industries,DABUR:Dabur India,GODREJCP:Godrej Consumer Products,MARICO:Marico,VBL:Varun Beverages',
  Pharma: 'SUNPHARMA:Sun Pharmaceutical,CIPLA:Cipla,DRREDDY:Dr. Reddys Laboratories,DIVISLAB:Divis Laboratories,LUPIN:Lupin,AUROPHARMA:Aurobindo Pharma,TORNTPHARM:Torrent Pharmaceuticals,ZYDUSLIFE:Zydus Lifesciences',
  Auto: 'MARUTI:Maruti Suzuki,M&M:Mahindra & Mahindra,TMPV:Tata Motors Passenger Vehicles,BAJAJ-AUTO:Bajaj Auto,EICHERMOT:Eicher Motors,HEROMOTOCO:Hero MotoCorp,TVSMOTOR:TVS Motor,ASHOKLEY:Ashok Leyland,BOSCHLTD:Bosch',
  Metal: 'TATASTEEL:Tata Steel,JSWSTEEL:JSW Steel,HINDALCO:Hindalco Industries,VEDL:Vedanta,JINDALSTEL:Jindal Steel,NMDC:NMDC,SAIL:Steel Authority of India',
  Energy: 'RELIANCE:Reliance Industries,ONGC:Oil and Natural Gas Corporation,NTPC:NTPC,POWERGRID:Power Grid Corporation,COALINDIA:Coal India',
  'Financial services': 'BAJFINANCE:Bajaj Finance,BAJAJFINSV:Bajaj Finserv,JIOFIN:Jio Financial Services,SHRIRAMFIN:Shriram Finance,HDFCLIFE:HDFC Life Insurance,SBILIFE:SBI Life Insurance',
  Infrastructure: 'LT:Larsen & Toubro,ULTRACEMCO:UltraTech Cement,GRASIM:Grasim Industries,ADANIPORTS:Adani Ports,ADANIENT:Adani Enterprises,BEL:Bharat Electronics',
  'Consumer and services': 'ASIANPAINT:Asian Paints,TITAN:Titan Company,TRENT:Trent,ETERNAL:Eternal,INDIGO:InterGlobe Aviation,BHARTIARTL:Bharti Airtel,APOLLOHOSP:Apollo Hospitals,MAXHEALTH:Max Healthcare'
};
export const UNIVERSE = Object.entries(GROUPS).flatMap(([sector, list]) => list.split(',').map(x => { const [symbol, name] = x.split(':'); return { symbol, name, sector }; }));

const NIFTY = 'ADANIENT ADANIPORTS APOLLOHOSP ASIANPAINT AXISBANK BAJAJ-AUTO BAJFINANCE BAJAJFINSV BEL BHARTIARTL CIPLA COALINDIA DRREDDY EICHERMOT ETERNAL GRASIM HCLTECH HDFCBANK HDFCLIFE HINDALCO HINDUNILVR ICICIBANK INDIGO INFY ITC JIOFIN JSWSTEEL KOTAKBANK LT M&M MARUTI MAXHEALTH NESTLEIND NTPC ONGC POWERGRID RELIANCE SBILIFE SBIN SHRIRAMFIN SUNPHARMA TATACONSUM TMPV TATASTEEL TCS TECHM TITAN TRENT ULTRACEMCO WIPRO'.split(' ');
const SENSEX = 'ADANIPORTS ASIANPAINT AXISBANK BAJFINANCE BAJAJFINSV BEL BHARTIARTL ETERNAL HCLTECH HDFCBANK HINDUNILVR ICICIBANK INDIGO INFY ITC KOTAKBANK LT M&M MARUTI NTPC POWERGRID RELIANCE SBIN SUNPHARMA TATASTEEL TCS TECHM TITAN TRENT ULTRACEMCO'.split(' ');
const group = s => UNIVERSE.filter(u => u.sector === s).map(u => u.symbol);
export const INDICES = [
  { name: 'NIFTY 50', symbols: NIFTY }, { name: 'SENSEX', symbols: SENSEX }, { name: 'NIFTY BANK', symbols: group('Bank') }, { name: 'NIFTY IT', symbols: group('IT') },
  { name: 'NIFTY AUTO', symbols: group('Auto') }, { name: 'NIFTY PHARMA', symbols: group('Pharma') }, { name: 'NIFTY FMCG', symbols: group('FMCG') }, { name: 'NIFTY METAL', symbols: group('Metal') }
];
