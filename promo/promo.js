// js/promo-broadcast.js — Module 8: Customer Special Offer & WhatsApp Broadcaster
// Enhanced with Auto Language by Customer (BM/Mandarin), Promo Auto-Translation, Poster Clipboard Support, Resizable Textboxes & Cross-Computer Sync
'use strict';

// ─── PRESET SEED DATA: NUTRIBRIDGE NUTRI ALPHA 800GM (209 TRANSACTIONS, 147 CUSTOMERS) ───
const NUTRI_ALPHA_PRESET_CAMPAIGN = {
  id: 'nutri-alpha-800g',
  name: 'NUTRIBRIDGE NUTRI ALPHA 800GM',
  productName: 'NUTRIBRIDGE NUTRI ALPHA 800GM',
  productCode: '132249',
  defaultPrice: 115,
  promoPrice: 105,
  normalPrice: 115,
  packSize: '800gm Tin',
  bookingSlug: 'nutri',
  bookingEnabled: true,
  isPreset: true,
  createdAt: '2026-10-28T00:00:00.000Z',
  defaultOfferDetails: 'Beli 2 Tin RM210 (Jimat RM20) + Percuma Shaker / 买2罐特惠 RM210（节省 RM20）+ 免费赠送摇摇杯，存货有限售完即止',
  defaultOfferDetailsEn: 'Buy 2 Tins at RM210 (Save RM20) + Free Shaker Cup, while stocks last',
  defaultOfferDetailsBm: 'Beli 2 Tin pada harga RM210 (Jimat RM20) + Percuma Shaker Cup, sementara stok masih ada',
  defaultOfferDetailsZh: '买2罐特惠 RM210（节省 RM20）+ 免费赠送摇摇杯，存货有限售完即止',
  defaultPromoPeriod: 'Sementara Stok Masih Ada / 存货有限，售完即止',
  customers: [{"id":"CUST_1","name":"LAI JON SEN","phone":"601121093229","totalQty":9,"totalSpent":1145,"lastDate":"30-08-26 0:00","firstDate":"28-01-26 0:00","salespersons":["NURHAFIZAH BINTI PAULI","LOLITA WONG LIN","JONG PEI CHOO","Muhammad Nur Farizin Bin Abdullah","KENIX LING WANG YING"],"history":[{"date":"28-01-26 0:00","price":115},{"date":"20-02-26 0:00","price":115},{"date":"14-04-26 0:00","price":115},{"date":"30-04-26 0:00","price":115},{"date":"17-05-26 0:00","price":115},{"date":"24-06-26 0:00","price":115},{"date":"12-07-26 0:00","price":115},{"date":"30-07-26 0:00","price":115},{"date":"30-08-26 0:00","price":225}]},{"id":"CUST_2","name":"RADIN MOHD NOR ABD QUDDUS BIN RADIN KADRI","phone":"60192111965","totalQty":1,"totalSpent":115,"lastDate":"30-01-26 0:00","firstDate":"30-01-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"30-01-26 0:00","price":115}]},{"id":"CUST_3","name":"EDMUND BANYOI ANAK GADAH","phone":"60198692892","totalQty":1,"totalSpent":115,"lastDate":"31-01-26 0:00","firstDate":"31-01-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"31-01-26 0:00","price":115}]},{"id":"CUST_4","name":"NG CHUN BEE","phone":"60168597418","totalQty":2,"totalSpent":450,"lastDate":"10-06-26 0:00","firstDate":"31-01-26 0:00","salespersons":["LOLITA WONG LIN","CHAI YEE SIAN"],"history":[{"date":"31-01-26 0:00","price":225},{"date":"10-06-26 0:00","price":225}]},{"id":"CUST_5","name":"OLIVIA ANAK TARANG","phone":"60138459331","totalQty":1,"totalSpent":115,"lastDate":"31-01-26 0:00","firstDate":"31-01-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"31-01-26 0:00","price":115}]},{"id":"CUST_6","name":"JONATHAN JANA ANAK ANGAT","phone":"60199008678","totalQty":1,"totalSpent":115,"lastDate":"31-01-26 0:00","firstDate":"31-01-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"31-01-26 0:00","price":115}]},{"id":"CUST_7","name":"AZZY BINTI HASBI","phone":"60199915015","totalQty":1,"totalSpent":115,"lastDate":"31-01-26 0:00","firstDate":"31-01-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"31-01-26 0:00","price":115}]},{"id":"CUST_8","name":"CHELSEA COHEN ANAK JOHNESS","phone":"60172707616","totalQty":1,"totalSpent":115,"lastDate":"14-02-26 0:00","firstDate":"14-02-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"14-02-26 0:00","price":115}]},{"id":"CUST_9","name":"TIONG TECK ONG","phone":"60168958065","totalQty":1,"totalSpent":115,"lastDate":"15-02-26 0:00","firstDate":"15-02-26 0:00","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"15-02-26 0:00","price":115}]},{"id":"CUST_10","name":"MONICA PHILIP ANGKOK","phone":"60128567492","totalQty":1,"totalSpent":225,"lastDate":"16-02-26 0:00","firstDate":"16-02-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"16-02-26 0:00","price":225}]},{"id":"CUST_11","name":"ANGELIA MYRA BINTI JIMMY","phone":"601131997165","totalQty":1,"totalSpent":225,"lastDate":"18-02-26 0:00","firstDate":"18-02-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"18-02-26 0:00","price":225}]},{"id":"CUST_12","name":"NOR SAFRINA BINTI SEPUNI","phone":"60169338307","totalQty":1,"totalSpent":115,"lastDate":"18-02-26 0:00","firstDate":"18-02-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"18-02-26 0:00","price":115}]},{"id":"CUST_13","name":"TOMMY ANAK JION","phone":"60136146261","totalQty":2,"totalSpent":230,"lastDate":"12-03-26 0:00","firstDate":"20-02-26 0:00","salespersons":["FIONA FIENA ANAK JAMES","CHAI YEE SIAN"],"history":[{"date":"20-02-26 0:00","price":115},{"date":"12-03-26 0:00","price":115}]},{"id":"CUST_14","name":"TAY MOI TZE","phone":"60138166338","totalQty":1,"totalSpent":115,"lastDate":"26-02-26 0:00","firstDate":"26-02-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"26-02-26 0:00","price":115}]},{"id":"CUST_15","name":"JULIE WONG PEK SIONG","phone":"60124423108","totalQty":1,"totalSpent":115,"lastDate":"28-02-26 0:00","firstDate":"28-02-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"28-02-26 0:00","price":115}]},{"id":"CUST_16","name":"YEO KOK SENG","phone":"60198880882","totalQty":5,"totalSpent":795,"lastDate":"10-06-26 0:00","firstDate":"10-03-26 0:00","salespersons":["CHAI YEE SIAN","JONG PEI CHOO","LOLITA WONG LIN"],"history":[{"date":"10-03-26 0:00","price":225},{"date":"17-05-26 0:00","price":225},{"date":"10-06-26 0:00","price":115},{"date":"10-06-26 0:00","price":115}]},{"id":"CUST_17","name":"LAI JIUNG HIAN","phone":"60107756556","totalQty":2,"totalSpent":230,"lastDate":"21-10-26 0:00","firstDate":"10-03-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"10-03-26 0:00","price":115},{"date":"21-10-26 0:00","price":115}]},{"id":"CUST_18","name":"LEE KUOK CHING","phone":"60168986300","totalQty":1,"totalSpent":225,"lastDate":"11-03-26 0:00","firstDate":"11-03-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"11-03-26 0:00","price":225}]},{"id":"CUST_19","name":"HO CHOU FANG","phone":"60122809029","totalQty":3,"totalSpent":675,"lastDate":"24-06-26 0:00","firstDate":"12-03-26 0:00","salespersons":["CHAI YEE SIAN","HANIESHA LOUNA ANAK DAGENG","JONG PEI CHOO"],"history":[{"date":"12-03-26 0:00","price":225},{"date":"12-04-26 0:00","price":225},{"date":"24-06-26 0:00","price":225}]},{"id":"CUST_20","name":"TING YUNG HUA","phone":"601110668658","totalQty":1,"totalSpent":225,"lastDate":"13-03-26 0:00","firstDate":"13-03-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"13-03-26 0:00","price":225}]},{"id":"CUST_21","name":"TIEW YIEN YIEN","phone":"60168870506","totalQty":1,"totalSpent":225,"lastDate":"13-03-26 0:00","firstDate":"13-03-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"13-03-26 0:00","price":225}]},{"id":"CUST_22","name":"MUHAMAD BIN ZULKIPLI","phone":"60138176441","totalQty":1,"totalSpent":115,"lastDate":"15-03-26 0:00","firstDate":"15-03-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"15-03-26 0:00","price":115}]},{"id":"CUST_23","name":"CHIA NYAT LIAN","phone":"60168513478","totalQty":1,"totalSpent":225,"lastDate":"15-03-26 0:00","firstDate":"15-03-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"15-03-26 0:00","price":225}]},{"id":"CUST_24","name":"ABANG ISNAINI GAPOR","phone":"601121888813","totalQty":3,"totalSpent":345,"lastDate":"10-10-26 0:00","firstDate":"16-03-26 0:00","salespersons":["LAI PEY SHYAN","KENIX LING WANG YING","FIONA FIENA ANAK JAMES"],"history":[{"date":"16-03-26 0:00","price":115},{"date":"30-06-26 0:00","price":115},{"date":"10-10-26 0:00","price":115}]},{"id":"CUST_25","name":"SIGAN ANAK INDAH","phone":"60198158151","totalQty":1,"totalSpent":225,"lastDate":"16-03-26 0:00","firstDate":"16-03-26 0:00","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"16-03-26 0:00","price":225}]},{"id":"CUST_26","name":"TING SING YIUNG","phone":"60135789228","totalQty":1,"totalSpent":115,"lastDate":"17-03-26 0:00","firstDate":"17-03-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"17-03-26 0:00","price":115}]},{"id":"CUST_27","name":"MOHAMAD SEZIKI BIN RABIAN","phone":"60146769843","totalQty":2,"totalSpent":230,"lastDate":"30-09-26 0:00","firstDate":"18-03-26 0:00","salespersons":["FIONA FIENA ANAK JAMES","NURHAFIZAH BINTI PAULI"],"history":[{"date":"18-03-26 0:00","price":115},{"date":"30-09-26 0:00","price":115}]},{"id":"CUST_28","name":"LEE SUK JOO","phone":"60138259188","totalQty":1,"totalSpent":225,"lastDate":"18-03-26 0:00","firstDate":"18-03-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"18-03-26 0:00","price":225}]},{"id":"CUST_29","name":"LIM ENG HUI","phone":"60146919831","totalQty":3,"totalSpent":675,"lastDate":"20-07-26 0:00","firstDate":"20-03-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG","JONG PEI CHOO"],"history":[{"date":"20-03-26 0:00","price":225},{"date":"20-07-26 0:00","price":225}]},{"id":"CUST_30","name":"MICK ANAK SEMBONG","phone":"601112035053","totalQty":1,"totalSpent":115,"lastDate":"20-03-26 0:00","firstDate":"20-03-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"20-03-26 0:00","price":115}]},{"id":"CUST_31","name":"CHONG NYUK NGO","phone":"60165795448","totalQty":4,"totalSpent":570,"lastDate":"23-09-26 0:00","firstDate":"20-03-26 0:00","salespersons":["LOLITA WONG LIN","CHAI YEE SIAN"],"history":[{"date":"20-03-26 0:00","price":225},{"date":"23-09-26 0:00","price":115},{"date":"23-09-26 0:00","price":115}]},{"id":"CUST_32","name":"DABBIE ANAK ANDIN","phone":"60128527715","totalQty":1,"totalSpent":225,"lastDate":"21-03-26 0:00","firstDate":"21-03-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"21-03-26 0:00","price":225}]},{"id":"CUST_33","name":"BONG KUI NYUK","phone":"60178513829","totalQty":1,"totalSpent":115,"lastDate":"23-03-26 0:00","firstDate":"23-03-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"23-03-26 0:00","price":115}]},{"id":"CUST_34","name":"UNAI ANAK CHUNGAT","phone":"60138164594","totalQty":1,"totalSpent":115,"lastDate":"24-03-26 0:00","firstDate":"24-03-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"24-03-26 0:00","price":115}]},{"id":"CUST_35","name":"CHAI NYUK FAH","phone":"60138133363","totalQty":2,"totalSpent":230,"lastDate":"24-08-26 0:00","firstDate":"26-03-26 0:00","salespersons":["JONG PEI CHOO","Daniela Janet Anak Mustapha"],"history":[{"date":"26-03-26 0:00","price":115},{"date":"24-08-26 0:00","price":115}]},{"id":"CUST_36","name":"LIKIN  ANAK JAGA","phone":"60198271486","totalQty":2,"totalSpent":340,"lastDate":"28-04-26 0:00","firstDate":"27-03-26 0:00","salespersons":["JONG PEI CHOO","NURHAFIZAH BINTI PAULI"],"history":[{"date":"27-03-26 0:00","price":115},{"date":"28-04-26 0:00","price":225}]},{"id":"CUST_37","name":"LIAW KIM SIONG","phone":"60138126168","totalQty":1,"totalSpent":115,"lastDate":"27-03-26 0:00","firstDate":"27-03-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"27-03-26 0:00","price":115}]},{"id":"CUST_38","name":"TIONG MING","phone":"60198168181","totalQty":1,"totalSpent":655,"lastDate":"28-03-26 0:00","firstDate":"28-03-26 0:00","salespersons":["LAI PEY SHYAN"],"history":[{"date":"28-03-26 0:00","price":655}]},{"id":"CUST_39","name":"LEE TING BIU","phone":"60198776739","totalQty":1,"totalSpent":115,"lastDate":"28-03-26 0:00","firstDate":"28-03-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"28-03-26 0:00","price":115}]},{"id":"CUST_40","name":"PIROS ANAK RINIP","phone":"60198878991","totalQty":4,"totalSpent":460,"lastDate":"18-09-26 0:00","firstDate":"28-03-26 0:00","salespersons":["CHAI YEE SIAN","FIONA FIENA ANAK JAMES","JONG PEI CHOO","NURHAFIZAH BINTI PAULI"],"history":[{"date":"28-03-26 0:00","price":115},{"date":"23-06-26 0:00","price":115},{"date":"20-08-26 0:00","price":115},{"date":"18-09-26 0:00","price":115}]},{"id":"CUST_41","name":"PHANG SEN","phone":"60198844594","totalQty":1,"totalSpent":115,"lastDate":"11-04-26 0:00","firstDate":"11-04-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"11-04-26 0:00","price":115}]},{"id":"CUST_42","name":"CHOO CHENG SIANG","phone":"60198360379","totalQty":1,"totalSpent":115,"lastDate":"11-04-26 0:00","firstDate":"11-04-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"11-04-26 0:00","price":115}]},{"id":"CUST_43","name":"LO NYET JIN","phone":"60165762536","totalQty":1,"totalSpent":225,"lastDate":"12-04-26 0:00","firstDate":"12-04-26 0:00","salespersons":["Connie Voon Zhi Yin"],"history":[{"date":"12-04-26 0:00","price":225}]},{"id":"CUST_44","name":"HO NYUK LI","phone":"60168445119","totalQty":2,"totalSpent":230,"lastDate":"18-07-26 0:00","firstDate":"13-04-26 0:00","salespersons":["Connie Voon Zhi Yin","Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"13-04-26 0:00","price":115},{"date":"18-07-26 0:00","price":115}]},{"id":"CUST_45","name":"YUSUF BIN AWI","phone":"60178113871","totalQty":1,"totalSpent":115,"lastDate":"16-04-26 0:00","firstDate":"16-04-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"16-04-26 0:00","price":115}]},{"id":"CUST_46","name":"TAY LIP CHORNG","phone":"601125040518","totalQty":2,"totalSpent":230,"lastDate":"10-07-26 0:00","firstDate":"16-04-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"16-04-26 0:00","price":115},{"date":"10-07-26 0:00","price":115}]},{"id":"CUST_47","name":"MOHAMAD HAFEAZAL","phone":"60198522962","totalQty":1,"totalSpent":115,"lastDate":"18-04-26 0:00","firstDate":"18-04-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"18-04-26 0:00","price":115}]},{"id":"CUST_48","name":"HON KAH KANG","phone":"60109720718","totalQty":1,"totalSpent":115,"lastDate":"21-04-26 0:00","firstDate":"21-04-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"21-04-26 0:00","price":115}]},{"id":"CUST_49","name":"LAW HUA LIANG","phone":"60198764018","totalQty":1,"totalSpent":115,"lastDate":"21-04-26 0:00","firstDate":"21-04-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"21-04-26 0:00","price":115}]},{"id":"CUST_50","name":"NORLELA BINTI RAZALI","phone":"601135937008","totalQty":4,"totalSpent":460,"lastDate":"26-09-26 0:00","firstDate":"21-04-26 0:00","salespersons":["FIONA FIENA ANAK JAMES","JONG PEI CHOO"],"history":[{"date":"21-04-26 0:00","price":115},{"date":"13-05-26 0:00","price":115},{"date":"27-07-26 0:00","price":115},{"date":"26-09-26 0:00","price":115}]},{"id":"CUST_51","name":"JOSEPHINE ANAK RIANG","phone":"60178536431","totalQty":2,"totalSpent":230,"lastDate":"30-05-26 0:00","firstDate":"24-04-26 0:00","salespersons":["FIONA FIENA ANAK JAMES","HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"24-04-26 0:00","price":115},{"date":"30-05-26 0:00","price":115}]},{"id":"CUST_52","name":"SATINA ANAK BERINAU","phone":"60138275056","totalQty":1,"totalSpent":115,"lastDate":"24-04-26 0:00","firstDate":"24-04-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"24-04-26 0:00","price":115}]},{"id":"CUST_53","name":"MOK YONG YU","phone":"60193133159","totalQty":1,"totalSpent":115,"lastDate":"30-04-26 0:00","firstDate":"30-04-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"30-04-26 0:00","price":115}]},{"id":"CUST_54","name":"LIEW JANG FOONG","phone":"60194678802","totalQty":1,"totalSpent":225,"lastDate":"30-04-26 0:00","firstDate":"30-04-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"30-04-26 0:00","price":225}]},{"id":"CUST_55","name":"LIEW JOON TAK","phone":"60194594509","totalQty":1,"totalSpent":115,"lastDate":"10-05-26 0:00","firstDate":"10-05-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"10-05-26 0:00","price":115}]},{"id":"CUST_56","name":"RADZIAH BINTI TINDI","phone":"60165079610","totalQty":1,"totalSpent":115,"lastDate":"11-05-26 0:00","firstDate":"11-05-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"11-05-26 0:00","price":115}]},{"id":"CUST_57","name":"TAJUL AKBAR","phone":"60138341944","totalQty":1,"totalSpent":115,"lastDate":"11-05-26 0:00","firstDate":"11-05-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"11-05-26 0:00","price":115}]},{"id":"CUST_58","name":"HO AH NYAIN","phone":"60168797658","totalQty":1,"totalSpent":115,"lastDate":"11-05-26 0:00","firstDate":"11-05-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"11-05-26 0:00","price":115}]},{"id":"CUST_59","name":"WEI CHUI PING","phone":"60198890178","totalQty":1,"totalSpent":225,"lastDate":"13-05-26 0:00","firstDate":"13-05-26 0:00","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"13-05-26 0:00","price":225}]},{"id":"CUST_60","name":"NIGEL YEO SEE KEE","phone":"601116652510","totalQty":1,"totalSpent":225,"lastDate":"18-05-26 0:00","firstDate":"18-05-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"18-05-26 0:00","price":225}]},{"id":"CUST_61","name":"MORIE ANAK DUNGGAU","phone":"60143685474","totalQty":1,"totalSpent":115,"lastDate":"18-05-26 0:00","firstDate":"18-05-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"18-05-26 0:00","price":115}]},{"id":"CUST_62","name":"CHANG LEE CHIN","phone":"60128807008","totalQty":1,"totalSpent":115,"lastDate":"18-05-26 0:00","firstDate":"18-05-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"18-05-26 0:00","price":115}]},{"id":"CUST_63","name":"HILDA FLORA ANAK RINAH","phone":"60198769074","totalQty":1,"totalSpent":225,"lastDate":"20-05-26 0:00","firstDate":"20-05-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"20-05-26 0:00","price":225}]},{"id":"CUST_64","name":"UH LEE LEE","phone":"60168970302","totalQty":1,"totalSpent":115,"lastDate":"20-05-26 0:00","firstDate":"20-05-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"20-05-26 0:00","price":115}]},{"id":"CUST_65","name":"LIN SHER LI","phone":"60176781558","totalQty":1,"totalSpent":115,"lastDate":"21-05-26 0:00","firstDate":"21-05-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"21-05-26 0:00","price":115}]},{"id":"CUST_66","name":"HASNAN BIN HASSAN","phone":"60198287300","totalQty":1,"totalSpent":115,"lastDate":"22-05-26 0:00","firstDate":"22-05-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"22-05-26 0:00","price":115}]},{"id":"CUST_67","name":"MISNA ANAK GUMBEK","phone":"60198875294","totalQty":6,"totalSpent":1130,"lastDate":"18-09-26 0:00","firstDate":"24-05-26 0:00","salespersons":["FIONA FIENA ANAK JAMES","Daniela Janet Anak Mustapha","JONG PEI CHOO","NURHAFIZAH BINTI PAULI","Ting Kwang Yu"],"history":[{"date":"24-05-26 0:00","price":225},{"date":"29-06-26 0:00","price":115},{"date":"29-06-26 0:00","price":225},{"date":"26-07-26 0:00","price":225},{"date":"18-09-26 0:00","price":115},{"date":"18-09-26 0:00","price":225}]},{"id":"CUST_68","name":"Hiew Tze Mui","phone":"60168765993","totalQty":10,"totalSpent":1150,"lastDate":"25-05-26 0:00","firstDate":"25-05-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"25-05-26 0:00","price":115},{"date":"25-05-26 0:00","price":115},{"date":"25-05-26 0:00","price":115},{"date":"25-05-26 0:00","price":115}]},{"id":"CUST_69","name":"YEO SIEW CHING","phone":"60128941838","totalQty":1,"totalSpent":225,"lastDate":"26-05-26 0:00","firstDate":"26-05-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"26-05-26 0:00","price":225}]},{"id":"CUST_70","name":"Lucy Anak Andil","phone":"60198893215","totalQty":6,"totalSpent":690,"lastDate":"27-05-26 0:00","firstDate":"27-05-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"27-05-26 0:00","price":115}]},{"id":"CUST_71","name":"KHIEW SUI JIN","phone":"60138225828","totalQty":3,"totalSpent":345,"lastDate":"28-05-26 0:00","firstDate":"28-05-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"28-05-26 0:00","price":115}]},{"id":"CUST_72","name":"CHAI WAN CHIN","phone":"60147867976","totalQty":1,"totalSpent":115,"lastDate":"29-05-26 0:00","firstDate":"29-05-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"29-05-26 0:00","price":115}]},{"id":"CUST_73","name":"TING SHYH SHENG","phone":"60128099801","totalQty":1,"totalSpent":115,"lastDate":"31-05-26 0:00","firstDate":"31-05-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"31-05-26 0:00","price":115}]},{"id":"CUST_74","name":"Chu Suk Lin","phone":"60168908023","totalQty":1,"totalSpent":115,"lastDate":"12-06-26 0:00","firstDate":"12-06-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"12-06-26 0:00","price":115}]},{"id":"CUST_75","name":"YEO YEE KANG","phone":"60198355168","totalQty":1,"totalSpent":115,"lastDate":"13-06-26 0:00","firstDate":"13-06-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"13-06-26 0:00","price":115}]},{"id":"CUST_76","name":"Chung May Kin","phone":"60168094286","totalQty":3,"totalSpent":345,"lastDate":"17-06-26 0:00","firstDate":"17-06-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"17-06-26 0:00","price":115},{"date":"17-06-26 0:00","price":115}]},{"id":"CUST_77","name":"CHAI KHEK HIUN","phone":"601155505583","totalQty":2,"totalSpent":230,"lastDate":"18-10-26 0:00","firstDate":"21-06-26 0:00","salespersons":["FIONA FIENA ANAK JAMES","NURHAFIZAH BINTI PAULI"],"history":[{"date":"21-06-26 0:00","price":115},{"date":"18-10-26 0:00","price":115}]},{"id":"CUST_78","name":"RADIAH ANAK JANGGOT","phone":"60198864658","totalQty":1,"totalSpent":115,"lastDate":"21-06-26 0:00","firstDate":"21-06-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"21-06-26 0:00","price":115}]},{"id":"CUST_79","name":"SEMRY ANAK SEMTIN","phone":"60138278157","totalQty":1,"totalSpent":225,"lastDate":"24-06-26 0:00","firstDate":"24-06-26 0:00","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"24-06-26 0:00","price":225}]},{"id":"CUST_80","name":"ROSEMARY ANAK SIRET","phone":"60138095857","totalQty":1,"totalSpent":115,"lastDate":"25-06-26 0:00","firstDate":"25-06-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"25-06-26 0:00","price":115}]},{"id":"CUST_81","name":"CHAI PHEI LAN","phone":"60168006763","totalQty":1,"totalSpent":115,"lastDate":"25-06-26 0:00","firstDate":"25-06-26 0:00","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"25-06-26 0:00","price":115}]},{"id":"CUST_82","name":"NG MIOW NOI","phone":"60135795123","totalQty":1,"totalSpent":115,"lastDate":"28-06-26 0:00","firstDate":"28-06-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"28-06-26 0:00","price":115}]},{"id":"CUST_83","name":"TEO CHONG NGIAN","phone":"60107856939","totalQty":1,"totalSpent":225,"lastDate":"28-06-26 0:00","firstDate":"28-06-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"28-06-26 0:00","price":225}]},{"id":"CUST_84","name":"HARWANDI","phone":"60135759940","totalQty":1,"totalSpent":115,"lastDate":"29-06-26 0:00","firstDate":"29-06-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"29-06-26 0:00","price":115}]},{"id":"CUST_85","name":"SIM KWANG MENG","phone":"60102897655","totalQty":2,"totalSpent":340,"lastDate":"11-07-26 0:00","firstDate":"11-07-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"11-07-26 0:00","price":115},{"date":"11-07-26 0:00","price":225}]},{"id":"CUST_86","name":"BONG SAN MOI","phone":"60168535952","totalQty":1,"totalSpent":115,"lastDate":"12-07-26 0:00","firstDate":"12-07-26 0:00","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"12-07-26 0:00","price":115}]},{"id":"CUST_87","name":"RICK METIL ANAK RIANG","phone":"601151952654","totalQty":1,"totalSpent":115,"lastDate":"14-07-26 0:00","firstDate":"14-07-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"14-07-26 0:00","price":115}]},{"id":"CUST_88","name":"MALING ANAK KALONG","phone":"6082611710","totalQty":1,"totalSpent":115,"lastDate":"15-07-26 0:00","firstDate":"15-07-26 0:00","salespersons":["LOLITA WONG LIN"],"history":[{"date":"15-07-26 0:00","price":115}]},{"id":"CUST_89","name":"BRONSON MOGGIE SULANG ANAK MURUI","phone":"60138117732","totalQty":1,"totalSpent":115,"lastDate":"15-07-26 0:00","firstDate":"15-07-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"15-07-26 0:00","price":115}]},{"id":"CUST_90","name":"LEE AH HIN","phone":"60109856838","totalQty":1,"totalSpent":115,"lastDate":"16-07-26 0:00","firstDate":"16-07-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"16-07-26 0:00","price":115}]},{"id":"CUST_91","name":"LAI JIN HIONG","phone":"60182067217","totalQty":2,"totalSpent":340,"lastDate":"10-10-26 0:00","firstDate":"16-07-26 0:00","salespersons":["KENIX LING WANG YING","JONG PEI CHOO"],"history":[{"date":"16-07-26 0:00","price":115},{"date":"10-10-26 0:00","price":225}]},{"id":"CUST_92","name":"Umi Hasma Salleh","phone":"60198378853","totalQty":1,"totalSpent":115,"lastDate":"17-07-26 0:00","firstDate":"17-07-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"17-07-26 0:00","price":115}]},{"id":"CUST_93","name":"ROSLINA BT ZAKARIA @ ROSALIND AK KUJA","phone":"601125001974","totalQty":1,"totalSpent":115,"lastDate":"19-07-26 0:00","firstDate":"19-07-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"19-07-26 0:00","price":115}]},{"id":"CUST_94","name":"SALINA ANAK JAMES MALONG","phone":"60194671968","totalQty":1,"totalSpent":115,"lastDate":"19-07-26 0:00","firstDate":"19-07-26 0:00","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"19-07-26 0:00","price":115}]},{"id":"CUST_95","name":"TING PIK KIONG","phone":"60127011750","totalQty":1,"totalSpent":225,"lastDate":"20-07-26 0:00","firstDate":"20-07-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"20-07-26 0:00","price":225}]},{"id":"CUST_96","name":"Chai Joon Khim","phone":"60198577058","totalQty":3,"totalSpent":455,"lastDate":"24-09-26 0:00","firstDate":"22-07-26 0:00","salespersons":["Daniela Janet Anak Mustapha","Ting Kwang Yu"],"history":[{"date":"22-07-26 0:00","price":115},{"date":"24-09-26 0:00","price":115},{"date":"24-09-26 0:00","price":225}]},{"id":"CUST_97","name":"LU HUONG LAI","phone":"60138033738","totalQty":1,"totalSpent":115,"lastDate":"22-07-26 0:00","firstDate":"22-07-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"22-07-26 0:00","price":115}]},{"id":"CUST_98","name":"CHAI KHEK HIUN","phone":"60115611","totalQty":1,"totalSpent":115,"lastDate":"26-07-26 0:00","firstDate":"26-07-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"26-07-26 0:00","price":115}]},{"id":"CUST_99","name":"THEN PIK SIA","phone":"60162319226","totalQty":1,"totalSpent":115,"lastDate":"26-07-26 0:00","firstDate":"26-07-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"26-07-26 0:00","price":115}]},{"id":"CUST_100","name":"VOON MUI JIN","phone":"601165757118","totalQty":1,"totalSpent":115,"lastDate":"28-07-26 0:00","firstDate":"28-07-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"28-07-26 0:00","price":115}]},{"id":"CUST_101","name":"WONG HONG CHIN","phone":"60168885344","totalQty":2,"totalSpent":230,"lastDate":"23-10-26 0:00","firstDate":"30-07-26 0:00","salespersons":["JONG PEI CHOO","CHAI YEE SIAN"],"history":[{"date":"30-07-26 0:00","price":115},{"date":"23-10-26 0:00","price":115}]},{"id":"CUST_102","name":"DORIS CHONG LIONG LIN","phone":"60143922912","totalQty":1,"totalSpent":115,"lastDate":"31-07-26 0:00","firstDate":"31-07-26 0:00","salespersons":["KENIX LING WANG YING"],"history":[{"date":"31-07-26 0:00","price":115}]},{"id":"CUST_103","name":"MOHAMAD JALI BIN LILI","phone":"60135792514","totalQty":1,"totalSpent":115,"lastDate":"10-08-26 0:00","firstDate":"10-08-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"10-08-26 0:00","price":115}]},{"id":"CUST_104","name":"Sia Tay Kuek","phone":"60168521169","totalQty":4,"totalSpent":570,"lastDate":"20-09-26 0:00","firstDate":"11-08-26 0:00","salespersons":["KENIX LING WANG YING","FIONA FIENA ANAK JAMES"],"history":[{"date":"11-08-26 0:00","price":225},{"date":"20-09-26 0:00","price":115},{"date":"20-09-26 0:00","price":115}]},{"id":"CUST_105","name":"KERINE ANAK GADEP","phone":"60198393031","totalQty":2,"totalSpent":230,"lastDate":"13-10-26 0:00","firstDate":"11-08-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG","Ting Kwang Yu"],"history":[{"date":"11-08-26 0:00","price":115},{"date":"13-10-26 0:00","price":115}]},{"id":"CUST_106","name":"NG SEY MOI","phone":"60108648228","totalQty":1,"totalSpent":225,"lastDate":"14-08-26 0:00","firstDate":"14-08-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"14-08-26 0:00","price":225}]},{"id":"CUST_107","name":"HAIRY BIN ALI","phone":"60178574075","totalQty":1,"totalSpent":115,"lastDate":"16-08-26 0:00","firstDate":"16-08-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"16-08-26 0:00","price":115}]},{"id":"CUST_108","name":"YONG WEE PIN","phone":"601116829106","totalQty":1,"totalSpent":115,"lastDate":"16-08-26 0:00","firstDate":"16-08-26 0:00","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"16-08-26 0:00","price":115}]},{"id":"CUST_109","name":"WONG SON ENG","phone":"60102715721","totalQty":1,"totalSpent":115,"lastDate":"17-08-26 0:00","firstDate":"17-08-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"17-08-26 0:00","price":115}]},{"id":"CUST_110","name":"NGIAN ANAK SELANG","phone":"60138272850","totalQty":1,"totalSpent":115,"lastDate":"18-08-26 0:00","firstDate":"18-08-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"18-08-26 0:00","price":115}]},{"id":"CUST_111","name":"CHAI SIEW MOI","phone":"601110578128","totalQty":2,"totalSpent":340,"lastDate":"22-10-26 0:00","firstDate":"19-08-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"19-08-26 0:00","price":115},{"date":"22-10-26 0:00","price":225}]},{"id":"CUST_112","name":"GILBERT JONG SIEW HUI","phone":"60143961188","totalQty":1,"totalSpent":115,"lastDate":"21-08-26 0:00","firstDate":"21-08-26 0:00","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"21-08-26 0:00","price":115}]},{"id":"CUST_113","name":"MOHAMMED AZIZUL BIN NASSIR","phone":"60138218691","totalQty":1,"totalSpent":115,"lastDate":"23-08-26 0:00","firstDate":"23-08-26 0:00","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"23-08-26 0:00","price":115}]},{"id":"CUST_114","name":"NULAI ANAK RUNDANG","phone":"60135680545","totalQty":1,"totalSpent":115,"lastDate":"23-08-26 0:00","firstDate":"23-08-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"23-08-26 0:00","price":115}]},{"id":"CUST_115","name":"CHONG LEE CHOO","phone":"60168596678","totalQty":2,"totalSpent":230,"lastDate":"24-10-26 0:00","firstDate":"24-08-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG","JONG PEI CHOO"],"history":[{"date":"24-08-26 0:00","price":115},{"date":"24-10-26 0:00","price":115}]},{"id":"CUST_116","name":"TENG CONG XIN","phone":"60128909212","totalQty":1,"totalSpent":115,"lastDate":"27-08-26 0:00","firstDate":"27-08-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"27-08-26 0:00","price":115}]},{"id":"CUST_117","name":"KONG CHIA LING","phone":"60146884858","totalQty":2,"totalSpent":340,"lastDate":"28-08-26 0:00","firstDate":"28-08-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"28-08-26 0:00","price":115},{"date":"28-08-26 0:00","price":225}]},{"id":"CUST_118","name":"VOON TZE MIN","phone":"60138292238","totalQty":1,"totalSpent":115,"lastDate":"29-08-26 0:00","firstDate":"29-08-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"29-08-26 0:00","price":115}]},{"id":"CUST_119","name":"NGILIA ANAK LUTAM","phone":"60147541647","totalQty":1,"totalSpent":115,"lastDate":"29-08-26 0:00","firstDate":"29-08-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"29-08-26 0:00","price":115}]},{"id":"CUST_120","name":"THOMAS ANAK EMPENI","phone":"60122694138","totalQty":1,"totalSpent":115,"lastDate":"30-08-26 0:00","firstDate":"30-08-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"30-08-26 0:00","price":115}]},{"id":"CUST_121","name":"TAN THUANG HUI","phone":"60165759883","totalQty":3,"totalSpent":675,"lastDate":"20-10-26 0:00","firstDate":"30-08-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG","Christina Lee Ying Ying"],"history":[{"date":"30-08-26 0:00","price":225},{"date":"30-08-26 0:00","price":225},{"date":"20-10-26 0:00","price":225}]},{"id":"CUST_122","name":"CHONG CHIEW YAN","phone":"60178992966","totalQty":2,"totalSpent":450,"lastDate":"23-10-26 0:00","firstDate":"31-08-26 0:00","salespersons":["JONG PEI CHOO","KENIX LING WANG YING"],"history":[{"date":"31-08-26 0:00","price":225},{"date":"23-10-26 0:00","price":225}]},{"id":"CUST_123","name":"LIIK HIE LOI","phone":"60168728017","totalQty":1,"totalSpent":115,"lastDate":"15-09-26 0:00","firstDate":"15-09-26 0:00","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"15-09-26 0:00","price":115}]},{"id":"CUST_124","name":"IMIR  TJHO","phone":"60168875905","totalQty":1,"totalSpent":115,"lastDate":"15-09-26 0:00","firstDate":"15-09-26 0:00","salespersons":["Ting Kwang Yu"],"history":[{"date":"15-09-26 0:00","price":115}]},{"id":"CUST_125","name":"CHUNG YIN LING","phone":"601116693493","totalQty":1,"totalSpent":115,"lastDate":"19-09-26 0:00","firstDate":"19-09-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"19-09-26 0:00","price":115}]},{"id":"CUST_126","name":"CHUNG AH GAN","phone":"60168316258","totalQty":1,"totalSpent":225,"lastDate":"20-09-26 0:00","firstDate":"20-09-26 0:00","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"20-09-26 0:00","price":225}]},{"id":"CUST_127","name":"KOO FOO KIAW","phone":"60128090836","totalQty":1,"totalSpent":115,"lastDate":"20-09-26 0:00","firstDate":"20-09-26 0:00","salespersons":["Ting Kwang Yu"],"history":[{"date":"20-09-26 0:00","price":115}]},{"id":"CUST_128","name":"CHAI LIAN CHOO","phone":"60138941176","totalQty":1,"totalSpent":225,"lastDate":"21-09-26 0:00","firstDate":"21-09-26 0:00","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"21-09-26 0:00","price":225}]},{"id":"CUST_129","name":"YEO SIEW CHIN","phone":"60198193376","totalQty":2,"totalSpent":450,"lastDate":"14-10-26 0:00","firstDate":"23-09-26 0:00","salespersons":["Ting Kwang Yu","JONG PEI CHOO"],"history":[{"date":"23-09-26 0:00","price":225},{"date":"14-10-26 0:00","price":225}]},{"id":"CUST_130","name":"TAN AI LAN","phone":"60168592845","totalQty":1,"totalSpent":115,"lastDate":"23-09-26 0:00","firstDate":"23-09-26 0:00","salespersons":["Ting Kwang Yu"],"history":[{"date":"23-09-26 0:00","price":115}]},{"id":"CUST_131","name":"MARUJU ANAK SADAGAR","phone":"60138386019","totalQty":1,"totalSpent":115,"lastDate":"24-09-26 0:00","firstDate":"24-09-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"24-09-26 0:00","price":115}]},{"id":"CUST_132","name":"LAI MUK SHIN","phone":"60168837003","totalQty":1,"totalSpent":115,"lastDate":"27-09-26 0:00","firstDate":"27-09-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"27-09-26 0:00","price":115}]},{"id":"CUST_133","name":"MOHAMMAD HAZILLIE BIN SATIM","phone":"60198540516","totalQty":1,"totalSpent":115,"lastDate":"30-09-26 0:00","firstDate":"30-09-26 0:00","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"30-09-26 0:00","price":115}]},{"id":"CUST_134","name":"MOHAMMAD AIDIL","phone":"60197252715","totalQty":1,"totalSpent":115,"lastDate":"30-09-26 0:00","firstDate":"30-09-26 0:00","salespersons":["JONG PEI CHOO"],"history":[{"date":"30-09-26 0:00","price":115}]},{"id":"CUST_135","name":"CHANG AH LAT","phone":"60168901321","totalQty":1,"totalSpent":115,"lastDate":"10-10-26 0:00","firstDate":"10-10-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"10-10-26 0:00","price":115}]},{"id":"CUST_136","name":"PHU KIM LAI","phone":"60168099102","totalQty":1,"totalSpent":115,"lastDate":"12-10-26 0:00","firstDate":"12-10-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"12-10-26 0:00","price":115}]},{"id":"CUST_137","name":"CANDY ANAK NYOMUI","phone":"60168982642","totalQty":1,"totalSpent":115,"lastDate":"13-10-26 0:00","firstDate":"13-10-26 0:00","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"13-10-26 0:00","price":115}]},{"id":"CUST_138","name":"SUHARTI ANAK BIGIN","phone":"601119352830","totalQty":1,"totalSpent":115,"lastDate":"16-10-26 0:00","firstDate":"16-10-26 0:00","salespersons":["Christina Lee Ying Ying"],"history":[{"date":"16-10-26 0:00","price":115}]},{"id":"CUST_139","name":"MARIA TUBAK","phone":"60192060778","totalQty":2,"totalSpent":450,"lastDate":"18-10-26 0:00","firstDate":"18-10-26 0:00","salespersons":["KENIX LING WANG YING"],"history":[{"date":"18-10-26 0:00","price":225},{"date":"18-10-26 0:00","price":225}]},{"id":"CUST_140","name":"LAI NYIK CHOI","phone":"60177768236","totalQty":1,"totalSpent":115,"lastDate":"18-10-26 0:00","firstDate":"18-10-26 0:00","salespersons":["Christina Lee Ying Ying"],"history":[{"date":"18-10-26 0:00","price":115}]},{"id":"CUST_141","name":"CHONG FOO TECK","phone":"60128799378","totalQty":1,"totalSpent":115,"lastDate":"18-10-26 0:00","firstDate":"18-10-26 0:00","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"18-10-26 0:00","price":115}]},{"id":"CUST_142","name":"WONG LEE SIONG","phone":"60146986888","totalQty":1,"totalSpent":115,"lastDate":"19-10-26 0:00","firstDate":"19-10-26 0:00","salespersons":["CHAI YEE SIAN"],"history":[{"date":"19-10-26 0:00","price":115}]},{"id":"CUST_143","name":"ROHANA BINTI DIMIN","phone":"60168874842","totalQty":1,"totalSpent":115,"lastDate":"20-10-26 0:00","firstDate":"20-10-26 0:00","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"20-10-26 0:00","price":115}]},{"id":"CUST_144","name":"SAMSOLL OBING","phone":"601119890438","totalQty":2,"totalSpent":340,"lastDate":"25-10-26 0:00","firstDate":"25-10-26 0:00","salespersons":["KENIX LING WANG YING"],"history":[{"date":"25-10-26 0:00","price":225},{"date":"25-10-26 0:00","price":115}]},{"id":"CUST_145","name":"CHIN KIT LAM","phone":"601170057400","totalQty":1,"totalSpent":115,"lastDate":"26-10-26 0:00","firstDate":"26-10-26 0:00","salespersons":["KENIX LING WANG YING"],"history":[{"date":"26-10-26 0:00","price":115}]},{"id":"CUST_146","name":"JEZAMINE FIONA ANAK RAYMOND BRAOH","phone":"60128655926","totalQty":3,"totalSpent":455,"lastDate":"26-10-26 0:00","firstDate":"26-10-26 0:00","salespersons":["KENIX LING WANG YING"],"history":[{"date":"26-10-26 0:00","price":115},{"date":"26-10-26 0:00","price":225},{"date":"26-10-26 0:00","price":115}]},{"id":"CUST_147","name":"CHAN YAW BENG","phone":"60146779535","totalQty":1,"totalSpent":115,"lastDate":"27-10-26 0:00","firstDate":"27-10-26 0:00","salespersons":["KENIX LING WANG YING"],"history":[{"date":"27-10-26 0:00","price":115}]}]
};

// ─── PRESET SEED DATA 2: NUTRIBRIDGE SHEEP PLACENTA 600MG E-STAMP PROMO (63 TRANSACTIONS, 43 CUSTOMERS) ───
const SHEEP_PLACENTA_PRESET_CAMPAIGN = {
  id: 'sheep-placenta-600mg',
  name: 'NUTRIBRIDGE SHEEP PLACENTA 600MG (E-STAMP BUY 6 FREE 1)',
  productName: 'NUTRIBRIDGE SHEEP PLACENTA 600MG WITH GRAPE SEED EXTRACT',
  productCode: '120697',
  defaultPrice: 299,
  promoPrice: 299,
  normalPrice: 299,
  packSize: 'BOX30 (Buy 6 Free 1)',
  bookingSlug: 'sheep',
  bookingEnabled: true,
  isPreset: true,
  createdAt: '2026-11-16T00:00:00.000Z',
  defaultOfferDetails: 'BUY 6 GET 1 FREE E-Stamp Campaign (1 BOX30 = 1 e-stamp, 1 SET90 = 3 e-stamps) | 集满 6 个电子印花，免费换领 1 盒 BOX30',
  defaultOfferDetailsEn: 'BUY 6 GET 1 FREE (Collect 6 e-stamps on Public Medicare App, get 1 BOX30 FREE! 1 BOX30 = 1 e-stamp | 1 SET90 = 3 e-stamps. Register for the E-Stamp campaign in the App before you buy)',
  defaultOfferDetailsBm: 'BELI 6 PERCUMA 1 (Kumpul 6 e-stamp dalam Public Medicare App, tebus 1 Kotak BOX30 PERCUMA! 1 BOX30 = 1 e-stamp | 1 SET90 = 3 e-stamp. Daftar kempen E-Stamp dalam App sebelum membeli)',
  defaultOfferDetailsZh: '买 6 送 1 电子印花活动（集满 6 个电子印花，免费换领 1 盒 BOX30！买 1 盒 BOX30 = 1 个电子印花 | 买 1 套 SET90 = 3 个电子印花。购买前请先在 Public Medicare App 登记电子印花活动）',
  defaultPromoPeriod: '16 Nov 2026 – 31 Dec 2027 / 2026年11月16日 – 2027年12月31日',
  defaultPosterUrlBm: 'assets/sheep-placenta-en.jpg',
  defaultPosterNameBm: 'sheep-placenta-en.jpg',
  defaultPosterUrlZh: 'assets/sheep-placenta-zh.jpg',
  defaultPosterNameZh: 'sheep-placenta-zh.jpg',
  customers: [{"id":"SP_CUST_1","name":"CHONG WEI FONG","phone":"60198348389","totalQty":2,"totalSpent":313,"lastDate":"10-22-26","firstDate":"10-20-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"10-22-26","qty":1,"price":14,"pack":"120697 - SOFTGEL","sp":"CHAI YEE SIAN"},{"date":"10-20-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_2","name":"BONG AH TIT","phone":"60142060121","totalQty":3,"totalSpent":88,"lastDate":"05-12-26","firstDate":"06-13-26","salespersons":["CHAI YEE SIAN","JONG PEI CHOO"],"history":[{"date":"05-12-26","qty":2,"price":14,"pack":"120697 - SOFTGEL","sp":"CHAI YEE SIAN"},{"date":"06-13-26","qty":1,"price":60,"pack":"120697 - 5 TAB","sp":"JONG PEI CHOO"}]},{"id":"SP_CUST_3","name":"LIEW JOO FAH","phone":"60168995891","totalQty":2,"totalSpent":170,"lastDate":"10-20-26","firstDate":"10-26-26","salespersons":["CHAI YEE SIAN","HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"10-20-26","qty":1,"price":60,"pack":"120697 - 5 TAB","sp":"CHAI YEE SIAN"},{"date":"10-26-26","qty":1,"price":110,"pack":"120697 - STRIP10","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"SP_CUST_4","name":"ANNIE ANAK EVEREADY @ EVERIDI","phone":"60189865589","totalQty":1,"totalSpent":60,"lastDate":"09-02-26","firstDate":"09-02-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"09-02-26","qty":1,"price":60,"pack":"120697 - 5 TAB","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"SP_CUST_5","name":"LAI AH HIONG","phone":"60112356184","totalQty":1,"totalSpent":60,"lastDate":"07-26-26","firstDate":"07-26-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"07-26-26","qty":1,"price":60,"pack":"120697 - 5 TAB","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"SP_CUST_6","name":"MANIK MIAH","phone":"60162271874","totalQty":1,"totalSpent":60,"lastDate":"06-04-26","firstDate":"06-04-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"06-04-26","qty":1,"price":60,"pack":"120697 - 5 TAB","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"SP_CUST_7","name":"CHAN PEK YIN","phone":"60168668009","totalQty":2,"totalSpent":359,"lastDate":"05-05-26","firstDate":"06-22-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"05-05-26","qty":1,"price":60,"pack":"120697 - 5 TAB","sp":"CHAI YEE SIAN"},{"date":"06-22-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_8","name":"LIEW CHOON MOY","phone":"60168668923","totalQty":2,"totalSpent":409,"lastDate":"10-14-26","firstDate":"10-02-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"10-14-26","qty":1,"price":110,"pack":"120697 - STRIP10","sp":"CHAI YEE SIAN"},{"date":"10-02-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_9","name":"PATRICK ANAK SINKA","phone":"601119840883","totalQty":1,"totalSpent":110,"lastDate":"06-22-26","firstDate":"06-22-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"06-22-26","qty":1,"price":110,"pack":"120697 - STRIP10","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"SP_CUST_10","name":"JAMIYA BINTI SUMADI","phone":"996600056067","totalQty":3,"totalSpent":180,"lastDate":"05-19-26","firstDate":"05-19-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"05-19-26","qty":3,"price":60,"pack":"120697 - 5 TAB","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_11","name":"BONG SIEW HUA","phone":"60165898855","totalQty":2,"totalSpent":568,"lastDate":"09-09-26","firstDate":"09-09-26","salespersons":["CHAI YEE SIAN","JONG PEI CHOO"],"history":[{"date":"09-09-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"},{"date":"09-09-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"JONG PEI CHOO"}]},{"id":"SP_CUST_12","name":"CHAI SHOON LEE","phone":"60198193265","totalQty":2,"totalSpent":598,"lastDate":"10-19-26","firstDate":"05-13-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"10-19-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"},{"date":"05-13-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_13","name":"LAI NYIT LI","phone":"60198199463","totalQty":3,"totalSpent":897,"lastDate":"10-19-26","firstDate":"06-15-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"10-19-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"},{"date":"08-08-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"},{"date":"06-15-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_14","name":"NG CHEE LICK","phone":"60143311225","totalQty":1,"totalSpent":299,"lastDate":"10-16-26","firstDate":"10-16-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"10-16-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_15","name":"ANNIE LAU SIEW HEE","phone":"60168960507","totalQty":1,"totalSpent":299,"lastDate":"10-15-26","firstDate":"10-15-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"10-15-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_16","name":"Hiew Tze Mui","phone":"60168765993","totalQty":1,"totalSpent":299,"lastDate":"10-14-26","firstDate":"10-14-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"10-14-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_17","name":"WEE HSIAO LIANG","phone":"60148848709","totalQty":1,"totalSpent":299,"lastDate":"09-23-26","firstDate":"09-23-26","salespersons":["Ting Kwang Yu"],"history":[{"date":"09-23-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"Ting Kwang Yu"}]},{"id":"SP_CUST_18","name":"GOH SIOK FANG","phone":"601110558988","totalQty":1,"totalSpent":299,"lastDate":"09-10-26","firstDate":"09-10-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"09-10-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_19","name":"LIEW LIAN FOH","phone":"60198578812","totalQty":1,"totalSpent":299,"lastDate":"09-09-26","firstDate":"09-09-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"09-09-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"JONG PEI CHOO"}]},{"id":"SP_CUST_20","name":"NG SZE SOON","phone":"60126689762","totalQty":1,"totalSpent":299,"lastDate":"09-08-26","firstDate":"09-08-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"09-08-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_21","name":"WONG YON HUAT","phone":"60198884489","totalQty":6,"totalSpent":3447,"lastDate":"09-08-26","firstDate":"07-03-26","salespersons":["JONG PEI CHOO","LOLITA WONG LIN","ERICA HO MING HUONG"],"history":[{"date":"09-08-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"JONG PEI CHOO"},{"date":"09-08-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"JONG PEI CHOO"},{"date":"05-29-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"LOLITA WONG LIN"},{"date":"09-08-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"JONG PEI CHOO"},{"date":"08-01-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"JONG PEI CHOO"},{"date":"07-03-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"ERICA HO MING HUONG"}]},{"id":"SP_CUST_22","name":"BOON KIM LIONG","phone":"60440206135357","totalQty":1,"totalSpent":299,"lastDate":"09-02-26","firstDate":"09-02-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"09-02-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_23","name":"FONG KHENG HUP","phone":"60139319000","totalQty":2,"totalSpent":1149,"lastDate":"08-25-26","firstDate":"09-07-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"08-25-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"JONG PEI CHOO"},{"date":"09-07-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"JONG PEI CHOO"}]},{"id":"SP_CUST_24","name":"HII CHAI","phone":"60138169985","totalQty":2,"totalSpent":598,"lastDate":"08-06-26","firstDate":"06-19-26","salespersons":["KENIX LING WANG YING","Daniela Janet Anak Mustapha"],"history":[{"date":"08-06-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"KENIX LING WANG YING"},{"date":"06-19-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"Daniela Janet Anak Mustapha"}]},{"id":"SP_CUST_25","name":"CHIN MIN YEN","phone":"60198772228","totalQty":1,"totalSpent":299,"lastDate":"08-06-26","firstDate":"08-06-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"08-06-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_26","name":"LO KUI FAH","phone":"6082612439","totalQty":3,"totalSpent":897,"lastDate":"08-01-26","firstDate":"05-09-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"08-01-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"},{"date":"06-27-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"},{"date":"05-09-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_27","name":"PHU KIM LAI","phone":"60168099102","totalQty":1,"totalSpent":299,"lastDate":"07-27-26","firstDate":"07-27-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"07-27-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_28","name":"TAN POH KING","phone":"60168099313","totalQty":1,"totalSpent":299,"lastDate":"07-26-26","firstDate":"07-26-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"07-26-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"JONG PEI CHOO"}]},{"id":"SP_CUST_29","name":"JACQUELYNE JINA ANAK JOSEPH HAWKER","phone":"60138229547","totalQty":1,"totalSpent":299,"lastDate":"07-23-26","firstDate":"07-23-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"07-23-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_30","name":"JOLAND ANAK MAT","phone":"601115816497","totalQty":1,"totalSpent":299,"lastDate":"07-13-26","firstDate":"07-13-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"07-13-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"SP_CUST_31","name":"LAI JIT SEN","phone":"60198877189","totalQty":1,"totalSpent":299,"lastDate":"07-08-26","firstDate":"07-08-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"07-08-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"SP_CUST_32","name":"SIM HENG CHOO","phone":"60198394742","totalQty":1,"totalSpent":299,"lastDate":"07-03-26","firstDate":"07-03-26","salespersons":["LOLITA WONG LIN"],"history":[{"date":"07-03-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"LOLITA WONG LIN"}]},{"id":"SP_CUST_33","name":"CHAN SOI HWA","phone":"60198899606","totalQty":1,"totalSpent":299,"lastDate":"07-03-26","firstDate":"07-03-26","salespersons":["ERICA HO MING HUONG"],"history":[{"date":"07-03-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"ERICA HO MING HUONG"}]},{"id":"SP_CUST_34","name":"LAI FUNG LAN","phone":"60143212982","totalQty":1,"totalSpent":299,"lastDate":"06-10-26","firstDate":"06-10-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"06-10-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_35","name":"LEE THAI LIN","phone":"60168075525","totalQty":1,"totalSpent":299,"lastDate":"06-01-26","firstDate":"06-01-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"06-01-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"JONG PEI CHOO"}]},{"id":"SP_CUST_36","name":"CHONG FOONG SIEW","phone":"60135653009","totalQty":2,"totalSpent":1149,"lastDate":"05-31-26","firstDate":"09-28-26","salespersons":["KENIX LING WANG YING","CHAI YEE SIAN"],"history":[{"date":"05-31-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"KENIX LING WANG YING"},{"date":"09-28-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_37","name":"CHANGAI ANAK BAKIR","phone":"60145788344","totalQty":1,"totalSpent":299,"lastDate":"05-03-26","firstDate":"05-03-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"05-03-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"SP_CUST_38","name":"CHAI SIEW KIM","phone":"60138058164","totalQty":1,"totalSpent":299,"lastDate":"05-02-26","firstDate":"05-02-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"05-02-26","qty":1,"price":299,"pack":"120697 - BOX30","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_39","name":"KUEH CHUI SAI","phone":"601120588871","totalQty":1,"totalSpent":800,"lastDate":"05-10-26","firstDate":"05-10-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"05-10-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"JONG PEI CHOO"}]},{"id":"SP_CUST_40","name":"LING SIEW HONG","phone":"60126121962","totalQty":1,"totalSpent":820,"lastDate":"08-28-26","firstDate":"08-28-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"08-28-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"CHAI YEE SIAN"}]},{"id":"SP_CUST_41","name":"CHOO CHIANG LAN","phone":"60178025131","totalQty":1,"totalSpent":850,"lastDate":"09-30-26","firstDate":"09-30-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"09-30-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"JONG PEI CHOO"}]},{"id":"SP_CUST_42","name":"LEE KHIAN SENG","phone":"60168863104","totalQty":1,"totalSpent":850,"lastDate":"09-23-26","firstDate":"09-23-26","salespersons":["Ting Kwang Yu"],"history":[{"date":"09-23-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"Ting Kwang Yu"}]},{"id":"SP_CUST_43","name":"PHANG THAU HUA","phone":"60198380515","totalQty":2,"totalSpent":1700,"lastDate":"09-22-26","firstDate":"08-05-26","salespersons":["HANIESHA LOUNA ANAK DAGENG","JONG PEI CHOO"],"history":[{"date":"09-22-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"HANIESHA LOUNA ANAK DAGENG"},{"date":"08-05-26","qty":1,"price":850,"pack":"120697 - SET90","sp":"JONG PEI CHOO"}]}]
};

// ─── PRESET SEED DATA 3: NUTRIBRIDGE FLEXSURE GOLD 850G — SENIORCARE ONE DAY SPECIAL (99 TRANSACTIONS, 66 CUSTOMERS) ───
const FLEXSURE_GOLD_PRESET_CAMPAIGN = {
  id: 'flexsure-gold-850g-seniorcare',
  name: 'FLEXSURE GOLD 850G — SENIORCARE ONE DAY SPECIAL (28 NOV 2026)',
  productName: 'NUTRIBRIDGE FLEXSURE GOLD 850G',
  productCode: '145848',
  defaultPrice: 85,
  promoPrice: 85,
  normalPrice: 110,
  packSize: '850g Can',
  bookingSlug: 'flexsure',
  bookingEnabled: true,
  isPreset: true,
  createdAt: '2026-11-22T00:00:00.000Z',
  defaultOfferDetails: '• Exclusive for *SENIORCARE Members only*\n• *ONE DAY SPECIAL:* ONLY *RM85/can* (Normal RM110, Save RM25/can!)\n• Limit 3 cans · First Come First Serve · While Stocks Last\n• 只限 *SeniorCare 乐龄会员*：一日特惠每罐 *RM85*（原会员价 RM110，每罐省 RM25！限量3罐，先到先得）',
  defaultOfferDetailsEn: '• EXCLUSIVE for *SENIORCARE Members only*\n• *ONE DAY SPECIAL:* ONLY *RM85/can* (Normal Member RM110 — Save RM25/can!)\n• Limited to 3 cans per customer · First Come First Serve · While Stocks Last\n• _(T&C apply)_',
  defaultOfferDetailsBm: '• EKSKLUSIF untuk *Ahli SeniorCare sahaja*\n• *TAWARAN 1 HARI ISTIMEWA:* HANYA *RM85 setin* (Harga Ahli Biasa RM110 — Jimat RM25 setin!)\n• Terhad 3 tin seorang · Siapa Cepat Dia Dapat · Sementara Stok Masih Ada\n• _(Tertakluk kepada terma & syarat)_',
  defaultOfferDetailsZh: '• 只限 *SeniorCare 乐龄会员* 专享\n• *一日特别优惠：* 每罐只需 *RM85*（原会员价 RM110，每罐立省 RM25！）\n• 每人限量 3 罐 · 先到先得 · 售完即止\n• _(须符合条款与条件)_',
  defaultPromoPeriod: '28 Nov 2026 (Saturday / Sabtu) — ONE DAY ONLY | 2026年11月28日（星期六）— 只限一天',
  defaultPromoPeriodBm: '28 Nov 2026 (Sabtu) — 1 HARI SAHAJA',
  defaultPromoPeriodEn: '28 Nov 2026 (Saturday) — ONE DAY ONLY',
  defaultPromoPeriodZh: '2026年11月28日（星期六）— 只限一天',
  defaultPosterUrlBm: 'assets/flexsure-gold-seniorcare.jpg',
  defaultPosterNameBm: 'flexsure-gold-seniorcare.jpg',
  defaultPosterUrlZh: 'assets/flexsure-gold-seniorcare.jpg',
  defaultPosterNameZh: 'flexsure-gold-seniorcare.jpg',
  customers: [{"id":"FG_CUST_1","name":"VINCENT A/L THARUMAN MANIAM","phone":"60196557356","totalQty":4,"totalSpent":420.0,"lastDate":"01-11-26","firstDate":"28-07-26","salespersons":["Christina Lee Ying Ying","HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"01-11-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"Christina Lee Ying Ying"},{"date":"28-07-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_2","name":"JONG SZE POH","phone":"60138864892","totalQty":1,"totalSpent":110.0,"lastDate":"01-11-26","firstDate":"01-11-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"01-11-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_3","name":"NELLY ANAK SIYUD","phone":"60138448936","totalQty":11,"totalSpent":1150.0,"lastDate":"31-10-26","firstDate":"05-05-26","salespersons":["FIONA FIENA ANAK JAMES","KENIX LING WANG YING","Daniela Janet Anak Mustapha"],"history":[{"date":"31-10-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"},{"date":"31-10-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"FIONA FIENA ANAK JAMES"},{"date":"01-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"KENIX LING WANG YING"},{"date":"01-09-26","qty":2,"price":110.0,"pack":"145848 - BOT","sp":"KENIX LING WANG YING"},{"date":"22-06-26","qty":3,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"},{"date":"05-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"Daniela Janet Anak Mustapha"}]},{"id":"FG_CUST_4","name":"TING KIE NGUOK","phone":"60166635567","totalQty":1,"totalSpent":110.0,"lastDate":"30-10-26","firstDate":"30-10-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"30-10-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_5","name":"WAI CHING HUNG","phone":"60168589580","totalQty":5,"totalSpent":550.0,"lastDate":"28-10-26","firstDate":"01-05-26","salespersons":["Muhammad Nur Farizin Bin Abdullah","Ting Kwang Yu","JONG PEI CHOO","LOLITA WONG LIN","HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"28-10-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Muhammad Nur Farizin Bin Abdullah"},{"date":"21-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Ting Kwang Yu"},{"date":"09-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"},{"date":"17-06-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"LOLITA WONG LIN"},{"date":"01-05-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_6","name":"TANG SING CHUNG","phone":"60198396753","totalQty":2,"totalSpent":220.0,"lastDate":"26-10-26","firstDate":"06-10-26","salespersons":["Muhammad Nur Farizin Bin Abdullah","CHAI YEE SIAN"],"history":[{"date":"26-10-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Muhammad Nur Farizin Bin Abdullah"},{"date":"06-10-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"CHAI YEE SIAN"}]},{"id":"FG_CUST_7","name":"HO KIM SENG","phone":"60138041186","totalQty":3,"totalSpent":320.0,"lastDate":"07-10-26","firstDate":"26-07-26","salespersons":["JONG PEI CHOO","NURHAFIZAH BINTI PAULI"],"history":[{"date":"07-10-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"NURHAFIZAH BINTI PAULI"},{"date":"26-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_8","name":"JI KYIEW LING","phone":"60198463807","totalQty":1,"totalSpent":110.0,"lastDate":"30-09-26","firstDate":"30-09-26","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"30-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Muhammad Nur Farizin Bin Abdullah"}]},{"id":"FG_CUST_9","name":"YONG BUI MIN","phone":"60168921136","totalQty":3,"totalSpent":330.0,"lastDate":"23-09-26","firstDate":"23-09-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"23-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"},{"date":"23-09-26","qty":2,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"FG_CUST_10","name":"WONG NGIE CHING","phone":"60198391522","totalQty":9,"totalSpent":880.0,"lastDate":"20-09-26","firstDate":"20-09-26","salespersons":["Ting Kwang Yu"],"history":[{"date":"20-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Ting Kwang Yu"},{"date":"20-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Ting Kwang Yu"},{"date":"20-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Ting Kwang Yu"},{"date":"20-09-26","qty":2,"price":110.0,"pack":"145848 - BOT","sp":"Ting Kwang Yu"},{"date":"20-09-26","qty":4,"price":110.0,"pack":"145848 - BOT","sp":"Ting Kwang Yu"}]},{"id":"FG_CUST_11","name":"MUHAMMAD NIZAM","phone":"601118730745","totalQty":1,"totalSpent":110.0,"lastDate":"17-09-26","firstDate":"17-09-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"17-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_12","name":"AUDREY ANAK GAPOH","phone":"60198592831","totalQty":1,"totalSpent":110.0,"lastDate":"16-09-26","firstDate":"16-09-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"16-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_13","name":"JONG PEI CHOO","phone":"60146936922","totalQty":1,"totalSpent":66.0,"lastDate":"11-09-26","firstDate":"11-09-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"11-09-26","qty":1,"price":66.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_14","name":"KAM BOON LAN","phone":"601125597198","totalQty":1,"totalSpent":110.0,"lastDate":"07-09-26","firstDate":"07-09-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"07-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_15","name":"CHIN YUN SHANG","phone":"60168866572","totalQty":1,"totalSpent":110.0,"lastDate":"07-09-26","firstDate":"07-09-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"07-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_16","name":"LAU CHING CHING","phone":"60198894658","totalQty":1,"totalSpent":110.0,"lastDate":"06-09-26","firstDate":"06-09-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"06-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_17","name":"BONG SIAW PHIN","phone":"60165783452","totalQty":1,"totalSpent":110.0,"lastDate":"05-09-26","firstDate":"05-09-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"05-09-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_18","name":"CHONG SIEW YAN","phone":"60138268866","totalQty":9,"totalSpent":903.5,"lastDate":"04-09-26","firstDate":"02-05-26","salespersons":["JONG PEI CHOO","FIONA FIENA ANAK JAMES"],"history":[{"date":"04-09-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"FIONA FIENA ANAK JAMES"},{"date":"18-07-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"JONG PEI CHOO"},{"date":"30-05-26","qty":3,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"},{"date":"02-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_19","name":"LUCY LIM","phone":"60168940856","totalQty":1,"totalSpent":110.0,"lastDate":"29-08-26","firstDate":"29-08-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"29-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_20","name":"CHIN YEW KWEE","phone":"60192889960","totalQty":4,"totalSpent":430.0,"lastDate":"28-08-26","firstDate":"08-06-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"28-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"},{"date":"28-08-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"HANIESHA LOUNA ANAK DAGENG"},{"date":"08-06-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_21","name":"KIU CHONG CHAI","phone":"60128921997","totalQty":2,"totalSpent":220.0,"lastDate":"27-08-26","firstDate":"19-08-26","salespersons":["KENIX LING WANG YING","Daniela Janet Anak Mustapha"],"history":[{"date":"27-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"KENIX LING WANG YING"},{"date":"19-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Daniela Janet Anak Mustapha"}]},{"id":"FG_CUST_22","name":"HOANG HUA ING","phone":"60109826659","totalQty":1,"totalSpent":110.0,"lastDate":"24-08-26","firstDate":"24-08-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"24-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_23","name":"GAN HOOK LEE","phone":"60148865888","totalQty":1,"totalSpent":110.0,"lastDate":"23-08-26","firstDate":"23-08-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"23-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_24","name":"NOOR SELASIAH","phone":"60146860181","totalQty":3,"totalSpent":300.0,"lastDate":"22-08-26","firstDate":"22-08-26","salespersons":["Muhammad Nur Farizin Bin Abdullah"],"history":[{"date":"22-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Muhammad Nur Farizin Bin Abdullah"},{"date":"22-08-26","qty":2,"price":110.0,"pack":"145848 - BOT","sp":"Muhammad Nur Farizin Bin Abdullah"}]},{"id":"FG_CUST_25","name":"CHUNG LEE CHU @ CHUNG KIAN HUA","phone":"996600596366","totalQty":1,"totalSpent":110.0,"lastDate":"22-08-26","firstDate":"22-08-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"22-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_26","name":"SATINA ANAK BERINAU","phone":"60138275056","totalQty":3,"totalSpent":300.0,"lastDate":"21-08-26","firstDate":"21-08-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"21-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"},{"date":"21-08-26","qty":2,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"FG_CUST_27","name":"MARGARET MARY BINTI STEPHEN LAISIH","phone":"60138528453","totalQty":2,"totalSpent":210.0,"lastDate":"15-08-26","firstDate":"15-08-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"15-08-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_28","name":"ABU BAKAR BIN SERAH","phone":"60168133023","totalQty":1,"totalSpent":110.0,"lastDate":"14-08-26","firstDate":"14-08-26","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"14-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"NURHAFIZAH BINTI PAULI"}]},{"id":"FG_CUST_29","name":"LIEW SIAW LEE","phone":"60168086929","totalQty":4,"totalSpent":393.5,"lastDate":"12-08-26","firstDate":"03-06-26","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"12-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"NURHAFIZAH BINTI PAULI"},{"date":"03-06-26","qty":3,"price":110.0,"pack":"145848 - BOT","sp":"NURHAFIZAH BINTI PAULI"}]},{"id":"FG_CUST_30","name":"CHIN TI FUNG","phone":"601172508358","totalQty":2,"totalSpent":210.0,"lastDate":"09-08-26","firstDate":"09-08-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"09-08-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_31","name":"CHOK SUK CHENG","phone":"60128118556","totalQty":6,"totalSpent":550.0,"lastDate":"08-08-26","firstDate":"08-08-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"08-08-26","qty":6,"price":630.0,"pack":"145848 - CTN6","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_32","name":"CHAI MIN NGEE","phone":"60198767238","totalQty":6,"totalSpent":550.0,"lastDate":"08-08-26","firstDate":"08-08-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"08-08-26","qty":6,"price":630.0,"pack":"145848 - CTN6","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_33","name":"PATRICK ANAK SINKA","phone":"601119840883","totalQty":2,"totalSpent":220.0,"lastDate":"07-08-26","firstDate":"27-05-26","salespersons":["JONG PEI CHOO","LOLITA WONG LIN"],"history":[{"date":"07-08-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"},{"date":"27-05-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"LOLITA WONG LIN"}]},{"id":"FG_CUST_34","name":"NANGOK @ NAGIE ANAK MEMBUAS","phone":"996600393069","totalQty":2,"totalSpent":210.0,"lastDate":"04-08-26","firstDate":"04-08-26","salespersons":["KENIX LING WANG YING"],"history":[{"date":"04-08-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"KENIX LING WANG YING"}]},{"id":"FG_CUST_35","name":"JONAS ANAK TAGAU","phone":"60198273410","totalQty":1,"totalSpent":110.0,"lastDate":"30-07-26","firstDate":"30-07-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"30-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_36","name":"ANGELIA RONIS ANAK NYOEL","phone":"60128522483","totalQty":1,"totalSpent":110.0,"lastDate":"30-07-26","firstDate":"30-07-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"30-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_37","name":"HU TUNG NIENG","phone":"60109609188","totalQty":1,"totalSpent":110.0,"lastDate":"30-07-26","firstDate":"30-07-26","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"30-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"NURHAFIZAH BINTI PAULI"}]},{"id":"FG_CUST_38","name":"KANG TIONG KIAT","phone":"60178832010","totalQty":2,"totalSpent":210.0,"lastDate":"29-07-26","firstDate":"29-07-26","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"29-07-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"Daniela Janet Anak Mustapha"}]},{"id":"FG_CUST_39","name":"CHIN CHIU HIAN","phone":"60138196336","totalQty":1,"totalSpent":110.0,"lastDate":"29-07-26","firstDate":"29-07-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"29-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_40","name":"WONG NGEE HUAT","phone":"60138492226","totalQty":2,"totalSpent":210.0,"lastDate":"22-07-26","firstDate":"22-07-26","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"22-07-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"Daniela Janet Anak Mustapha"}]},{"id":"FG_CUST_41","name":"VALERIE CHRISCA ANAK AGO","phone":"601115909660","totalQty":3,"totalSpent":320.0,"lastDate":"20-07-26","firstDate":"20-07-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"20-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"},{"date":"20-07-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"FG_CUST_42","name":"SIPEN BIN YAMAN","phone":"60165893959","totalQty":1,"totalSpent":110.0,"lastDate":"13-07-26","firstDate":"13-07-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"13-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"CHAI YEE SIAN"}]},{"id":"FG_CUST_43","name":"CHAI FUI CHIN","phone":"60148973552","totalQty":2,"totalSpent":210.0,"lastDate":"09-07-26","firstDate":"09-07-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"09-07-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_44","name":"HILDA HA SWEE HIONG","phone":"60168611963","totalQty":1,"totalSpent":110.0,"lastDate":"09-07-26","firstDate":"09-07-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"09-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_45","name":"SIM CHAI HUA","phone":"60146876177","totalQty":1,"totalSpent":110.0,"lastDate":"09-07-26","firstDate":"09-07-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"09-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_46","name":"CHRISTINA WANDY ANAK DENNISON","phone":"601125051598","totalQty":1,"totalSpent":110.0,"lastDate":"07-07-26","firstDate":"07-07-26","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"07-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"NURHAFIZAH BINTI PAULI"}]},{"id":"FG_CUST_47","name":"ANIN ANAK NOPEY","phone":"60197035449","totalQty":1,"totalSpent":110.0,"lastDate":"06-07-26","firstDate":"06-07-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"06-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_48","name":"LIM SEK CHZE","phone":"60168583995","totalQty":2,"totalSpent":220.0,"lastDate":"04-07-26","firstDate":"07-06-26","salespersons":["ERICA HO MING HUONG","JONG PEI CHOO"],"history":[{"date":"04-07-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"ERICA HO MING HUONG"},{"date":"07-06-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_49","name":"WILLIE MINA ANAK HUSSIEN","phone":"60134851977","totalQty":1,"totalSpent":110.0,"lastDate":"25-06-26","firstDate":"25-06-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"25-06-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"FG_CUST_50","name":"JOYCE ANAK JAMONG","phone":"60128996521","totalQty":1,"totalSpent":110.0,"lastDate":"13-06-26","firstDate":"13-06-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"13-06-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"FG_CUST_51","name":"CHONG SZE THAT","phone":"60149999131","totalQty":1,"totalSpent":110.0,"lastDate":"13-06-26","firstDate":"13-06-26","salespersons":["HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"13-06-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"HANIESHA LOUNA ANAK DAGENG"}]},{"id":"FG_CUST_52","name":"KONG MOI HUA","phone":"60138956632","totalQty":1,"totalSpent":110.0,"lastDate":"11-06-26","firstDate":"11-06-26","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"11-06-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"NURHAFIZAH BINTI PAULI"}]},{"id":"FG_CUST_53","name":"APUK ANAK SENGEK","phone":"601139283518","totalQty":1,"totalSpent":110.0,"lastDate":"10-06-26","firstDate":"10-06-26","salespersons":["Daniela Janet Anak Mustapha"],"history":[{"date":"10-06-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"Daniela Janet Anak Mustapha"}]},{"id":"FG_CUST_54","name":"ROMELA ANAK FRANCIS","phone":"601119384300","totalQty":4,"totalSpent":410.0,"lastDate":"04-06-26","firstDate":"09-05-26","salespersons":["FIONA FIENA ANAK JAMES","HANIESHA LOUNA ANAK DAGENG"],"history":[{"date":"04-06-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"HANIESHA LOUNA ANAK DAGENG"},{"date":"09-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"FG_CUST_55","name":"MIGUI ANAK ENDOK","phone":"60128524832","totalQty":1,"totalSpent":110.0,"lastDate":"29-05-26","firstDate":"29-05-26","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"29-05-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"NURHAFIZAH BINTI PAULI"}]},{"id":"FG_CUST_56","name":"LEE CHAI FEN","phone":"60168777794","totalQty":3,"totalSpent":283.5,"lastDate":"28-05-26","firstDate":"28-05-26","salespersons":["LOLITA WONG LIN"],"history":[{"date":"28-05-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"LOLITA WONG LIN"},{"date":"28-05-26","qty":3,"price":110.0,"pack":"145848 - BOT","sp":"LOLITA WONG LIN"}]},{"id":"FG_CUST_57","name":"LAI MUK LAN","phone":"60198193386","totalQty":2,"totalSpent":200.0,"lastDate":"24-05-26","firstDate":"24-05-26","salespersons":["KENIX LING WANG YING"],"history":[{"date":"24-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"KENIX LING WANG YING"}]},{"id":"FG_CUST_58","name":"IDI ANAK GALI","phone":"60198669264","totalQty":2,"totalSpent":200.0,"lastDate":"23-05-26","firstDate":"23-05-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"23-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_59","name":"TAN PENG KING","phone":"60138268899","totalQty":3,"totalSpent":310.0,"lastDate":"15-05-26","firstDate":"15-05-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"15-05-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"JONG PEI CHOO"},{"date":"15-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_60","name":"ALI ANAK BOSEN","phone":"60138089619","totalQty":2,"totalSpent":200.0,"lastDate":"12-05-26","firstDate":"12-05-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"12-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"CHAI YEE SIAN"}]},{"id":"FG_CUST_61","name":"PHANG KHUEN @ PHANG KHUEN FA","phone":"60612511","totalQty":1,"totalSpent":110.0,"lastDate":"12-05-26","firstDate":"12-05-26","salespersons":["CHAI YEE SIAN"],"history":[{"date":"12-05-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"CHAI YEE SIAN"}]},{"id":"FG_CUST_62","name":"TIAN NYAK FANG@TIAN CHIEW HIONG","phone":"60198884271","totalQty":2,"totalSpent":200.0,"lastDate":"11-05-26","firstDate":"11-05-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"11-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_63","name":"WONG SIEW KIONG","phone":"60138045962","totalQty":2,"totalSpent":200.0,"lastDate":"09-05-26","firstDate":"09-05-26","salespersons":["FIONA FIENA ANAK JAMES"],"history":[{"date":"09-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"FIONA FIENA ANAK JAMES"}]},{"id":"FG_CUST_64","name":"CHIN HON THIEN","phone":"996600135051","totalQty":2,"totalSpent":200.0,"lastDate":"09-05-26","firstDate":"09-05-26","salespersons":["JONG PEI CHOO"],"history":[{"date":"09-05-26","qty":2,"price":210.0,"pack":"145848 - 2 BOT","sp":"JONG PEI CHOO"}]},{"id":"FG_CUST_65","name":"LEE MEE YEE","phone":"60189760810","totalQty":1,"totalSpent":110.0,"lastDate":"03-05-26","firstDate":"03-05-26","salespersons":["LOLITA WONG LIN"],"history":[{"date":"03-05-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"LOLITA WONG LIN"}]},{"id":"FG_CUST_66","name":"HELEN ANAK KILI","phone":"60138054564","totalQty":1,"totalSpent":110.0,"lastDate":"01-05-26","firstDate":"01-05-26","salespersons":["NURHAFIZAH BINTI PAULI"],"history":[{"date":"01-05-26","qty":1,"price":110.0,"pack":"145848 - BOT","sp":"NURHAFIZAH BINTI PAULI"}]}]
};

// ─── PRESET SEED DATA 4: AIRDOC AI RETINAL & VASCULAR HEALTH SCREENING (BILINGUAL, MY-LAW COMPLIANT) ───
const AIRDOC_BOOKING_URL = 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/patient/index.html?book=1&service=airdoc';

const AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN = {
  id: 'airdoc-retinal-screening-ks01',
  name: '👁️ AIRDOC AI RETINAL & VASCULAR SCREENING (BILINGUAL)',
  productName: 'AirDoc AI 眼底与微血管健康筛查 | Saringan Kesihatan Retina & Salur Darah',
  productCode: 'AIRDOC_SCREENING',
  campaignType: 'health_screening',
  defaultPrice: 0, // Intentionally 0: Malaysia healthcare advertising rules prohibit price display in public broadcasts (member fee disclosed transparently inside booking portal)
  isPreset: true,
  createdAt: '2026-12-13T00:00:00.000Z',
  defaultLanguage: 'auto',
  defaultBookingUrl: AIRDOC_BOOKING_URL,
  defaultOfferDetails: '• 快速无痛，无需滴散瞳药水（约 5 分钟）| Cepat & tidak menyakitkan, tanpa ubat titis mata (~5 minit)\n• 清晰检视眼底与微血管健康趋势 | Memantau kesihatan retina & salur darah halus secara berkala\n• 由 William 执业药剂师一对一讲解报告与健康建议 | Penerangan laporan 1-ke-1 & nasihat kesihatan oleh Farmasis William',
  defaultOfferDetailsEn: '• Fast & painless retinal wellness scan (~5 minutes, no eye drops needed)\n• Non-invasive view of retinal & micro-vessel wellness indicators\n• Includes 1-on-1 report explanation & health guidance by Pharmacist William Chai',
  defaultOfferDetailsBm: '• Pantas & tidak menyakitkan (~5 minit, tanpa ubat titis mata)\n• Memantau kesihatan retina & salur darah halus secara tidak invasif\n• Termasuk penerangan laporan 1-ke-1 & nasihat kesihatan oleh Farmasis William',
  defaultOfferDetailsZh: '• 快速无痛，无需滴散瞳药水（全程约 5 分钟）\n• 无创清晰检视眼底与微血管健康指标，提早掌握健康趋势\n• 包含 William 执业药剂师一对一详细报告讲解与日常健康建议',
  defaultPromoPeriod: '预约制（William 执业药剂师亲自解读）| Mengikut Temujanji bersama Farmasis William',
  defaultPromoPeriodEn: 'By Appointment with Pharmacist William Chai',
  defaultPromoPeriodBm: 'Mengikut Temujanji bersama Farmasis William',
  defaultPromoPeriodZh: '预约制（William 执业药剂师亲自解读）',
  defaultPosterUrlBm: 'assets/airdoc-retinal-screening.jpg',
  defaultPosterNameBm: 'airdoc-retinal-screening.jpg',
  defaultPosterUrlZh: 'assets/airdoc-retinal-screening.jpg',
  defaultPosterNameZh: 'airdoc-retinal-screening.jpg',
  customTemplates: {
    bilingual: `您好 / Salam sejahtera {name} 👋
这里是 PMG Pharmacy {branch} 的 William 执业药剂师（Farmasis William）。

👁️ *眼睛是健康之窗 · 每年一次眼底与微血管健康筛查*
*Mata Cermin Kesihatan · Saringan Kesihatan Retina & Salur Darah Tahunan*

眼睛是全身唯一可以直接、无创观察微血管健康状况的窗口。对于平时定期关注血压、血脂或血糖管理的成年人，每年进行一次眼底健康筛查格外有意义。

Mata merupakan satu-satunya bahagian tubuh di mana keadaan salur darah halus boleh diperhatikan secara langsung tanpa kesakitan. Saringan tahunan ini amat digalakkan khususnya bagi dewasa yang memantau tekanan darah, kolesterol atau paras gula secara berkala.

✨ *AirDoc AI 眼底健康筛查特点 / Kelebihan Saringan AirDoc:*
{offer_details}

📅 *点击下方链接查看筛查详情并预约时段 / Tekan pautan di bawah untuk maklumat penuh & tempah slot:*
👉 {booking_link}

📍 *地点 / Lokasi:* PMG Pharmacy {branch}
📞 *联络 / Hubungi:*
{contact}

_(温馨提示：此项为健康筛查评估服务，并非医疗诊断；如有需要，药剂师将建议进一步就医检查。/ Nota: Saringan kesihatan sahaja, bukan diagnosis perubatan.)_`,

    zh: `您好 {name} 👋
这里是 PMG Pharmacy {branch} 的 William 执业药剂师。

👁️ *眼睛是健康之窗 · 每年一次眼底与微血管健康筛查*

眼睛是全身唯一可以直接、无创观察微血管健康状况的窗口。对于平时定期关注血压、血脂或血糖管理的成年人，每年进行一次眼底健康筛查格外有意义。

✨ *AirDoc AI 眼底健康筛查特点：*
{offer_details}

📅 *点击下方链接查看筛查详情并预约您的专属时段：*
👉 {booking_link}

📍 *门店地点：* PMG Pharmacy {branch}
📞 *联络电话：*
{contact}

_(温馨提示：此项为健康筛查评估服务，并非医疗诊断；如有需要，药剂师将建议您进一步就医检查。)_`,

    bm: `Salam sejahtera {name} 👋
Saya Farmasis William daripada PMG Pharmacy {branch}.

👁️ *Mata Cermin Kesihatan · Saringan Kesihatan Retina & Salur Darah Tahunan*

Mata merupakan satu-satunya bahagian tubuh di mana keadaan salur darah halus boleh diperhatikan secara langsung tanpa kesakitan. Saringan tahunan ini amat digalakkan khususnya bagi dewasa yang memantau tekanan darah, kolesterol atau paras gula secara berkala.

✨ *Kelebihan Saringan AirDoc:*
{offer_details}

📅 *Tekan pautan di bawah untuk melihat maklumat penuh saringan & menempah slot masa anda:*
👉 {booking_link}

📍 *Lokasi:* PMG Pharmacy {branch}
📞 *Hubungi:*
{contact}

_(Nota: Perkhidmatan ini adalah saringan kesihatan sahaja dan bukan diagnosis perubatan. Rujukan doktor akan dinasihatkan sekiranya perlu.)_`,

    en: `Hello {name} 👋
Warm regards from Pharmacist William at PMG Pharmacy {branch}.

👁️ *Eyes: A Window to Your Health · Annual Retinal & Micro-Vessel Wellness Screening*

The retina is the only part of the body where tiny blood vessels can be viewed directly and non-invasively. An annual retinal wellness screening is especially worthwhile for adults who routinely monitor their blood pressure, cholesterol, or blood sugar.

✨ *AirDoc AI Retinal Screening Highlights:*
{offer_details}

📅 *Tap the link below to view full screening details and book your appointment slot:*
👉 {booking_link}

📍 *Location:* PMG Pharmacy {branch}
📞 *Contact:*
{contact}

_(Note: This is a wellness screening service only and not a medical diagnosis. Doctor evaluation will be advised if needed.)_`
  },
  customDynamicStyles: {
    bilingual: [
      `{greeting} {name} 👋
这里是 PMG Pharmacy {branch} 的 William 执业药剂师（Farmasis William）。

👁️ *眼睛是健康之窗 · 每年一次眼底与微血管健康筛查*
*Mata Cermin Kesihatan · Saringan Kesihatan Retina & Salur Darah Tahunan*

{眼睛是全身唯一可以直接、无创观察微血管健康状况的窗口|很多人不知道，眼底其实是全身唯一可以直接观察细小微血管的窗口}。对于平时定期关注血压、血脂或血糖管理的成年人，每年做一次眼底健康筛查非常安心。

{Mata merupakan satu-satunya bahagian tubuh di mana salur darah halus dapat dilihat secara langsung tanpa kesakitan|Tahukah anda, pemeriksaan retina membolehkan keadaan salur darah halus dipantau dengan pantas dan selesa}. Saringan tahunan ini amat digalakkan bagi dewasa yang memantau tekanan darah, kolesterol atau paras gula secara berkala.

✨ *筛查亮点 / Kelebihan Saringan AirDoc:*
{offer_details}

📅 *{点击下方链接查看完整详情并选择预约时段|欢迎点击预约链接查看详情与可选时间} / Tekan pautan di bawah untuk info penuh & tempah slot:*
👉 {booking_link}

📍 PMG Pharmacy {branch}
{contact}

_(温馨提示：此项为健康筛查评估服务，并非医疗诊断。/ Nota: Saringan kesihatan sahaja, bukan diagnosis perubatan.)_`,

      `{greeting} {name}，{祝您健康安康|希望您最近一切安好}！🌿
这里是 PMG Pharmacy {branch} 的 William 执业药剂师（Farmasis William）。

想和您分享一项{非常实用|简单又安心}的年度健康筛查 —— *AirDoc AI 眼底与微血管健康筛查*（*Saringan Kesihatan Retina & Salur Darah*）。

{无论平时是否有定期关注血压、血脂或血糖，每年检查一次眼底微血管都能帮助我们更早了解身体状态|对于注重血压、胆固醇或血糖健康管理的成年人，定期做眼底健康筛查是一项很好的健康习惯}。

Bagi dewasa yang menjaga kesihatan tekanan darah, kolesterol atau paras gula, pemeriksaan retina setahun sekali amat bermakna untuk memantau kesihatan mata dan salur darah halus lebih awal.

✨ *筛查特色 / Maklumat Ringkas:*
{offer_details}

🗓️ *查看完整筛查详情并预约时间 / Lihat maklumat penuh & pilih slot masa anda:*
👉 {booking_link}

📍 PMG Pharmacy {branch}
{contact}

_(温馨提示：此项为健康筛查评估服务，并非医疗诊断。/ Nota: Saringan kesihatan sahaja, bukan diagnosis perubatan.)_`,

      `{greeting} {name} 👋
来自 PMG Pharmacy {branch} William 执业药剂师的贴心健康提醒（Peringatan Kesihatan daripada Farmasis William）：

👁️ *守护视力与微血管健康 · AirDoc AI 眼底筛查*
*Lindungi Penglihatan & Salur Darah Halus · Saringan Retina AirDoc*

{无需散瞳、快速无痛，只需约 5 分钟即可完成眼底拍照筛查|全程快速、舒适且无需滴眼药水，完成后将由我亲自为您讲解筛查报告}。特别推荐给平时有关注血压、血脂或血糖管理的顾客每年定期检查一次。

Cepat, selesa dan tanpa ubat titis mata — laporan saringan akan diterangkan secara peribadi oleh Farmasis William. Amat disyorkan setahun sekali buat dewasa yang memantau tekanan darah, kolesterol atau paras gula.

✨ *服务包含 / Termasuk:*
{offer_details}

📅 *立即点击链接查看详情与预约时段 / Tekan pautan untuk info penuh & tempah temujanji:*
👉 {booking_link}

📍 PMG Pharmacy {branch}
{contact}

_(温馨提示：此项为健康筛查服务，并非医疗诊断；如有需要可协助建议进一步就医。/ Nota: Saringan kesihatan sahaja, bukan diagnosis perubatan.)_`
    ],
    zh: [
      `{greeting} {name} 👋
这里是 PMG Pharmacy {branch} 的 William 执业药剂师。

👁️ *眼睛是健康之窗 · 每年一次眼底与微血管健康筛查*

{眼睛是全身唯一可以直接、无创观察微血管健康状况的窗口|很多人不知道，透过眼底拍照就能直观了解细小微血管的健康状态}。对于平时定期关注血压、血脂或血糖管理的成年人，每年进行一次眼底健康筛查格外安心。

✨ *AirDoc AI 眼底筛查特点：*
{offer_details}

📅 *点击下方链接查看筛查详情并选择预约时段：*
👉 {booking_link}

📍 PMG Pharmacy {branch}
{contact}

_(温馨提示：此项为健康筛查评估服务，并非医疗诊断；如有需要，药剂师将建议进一步就医检查。)_`,
      `{greeting} {name}，{祝您平安健康|希望您近来一切顺心}！🌿
我是 PMG Pharmacy {branch} 的 William 执业药剂师。

想提醒您，*AirDoc AI 眼底与微血管健康筛查* 现已开放预约。{全程快速无痛、无需滴散瞳药水，完成后我会亲自一对一为您解读报告|只需约 5 分钟即可完成无创眼底健康筛查，并附药剂师一对一讲解}，特别适合平时定期关注血压、血脂或血糖管理的成年人每年检查一次。

✨ *筛查内容：*
{offer_details}

🗓️ *点击链接查看完整详情及预约时间：*
👉 {booking_link}

📍 PMG Pharmacy {branch}
{contact}

_(注：此项为健康筛查评估，并非医疗诊断。)_`
    ],
    bm: [
      `{greeting} {name} 👋
Saya Farmasis William daripada PMG Pharmacy {branch}.

👁️ *Mata Cermin Kesihatan · Saringan Kesihatan Retina & Salur Darah Tahunan*

{Mata merupakan satu-satunya bahagian tubuh di mana salur darah halus boleh diperhatikan secara langsung tanpa kesakitan|Pemeriksaan retina membolehkan keadaan mata dan salur darah halus dipantau dengan pantas dan selesa}. Saringan tahunan ini amat digalakkan khususnya bagi dewasa yang memantau tekanan darah, kolesterol atau paras gula secara berkala.

✨ *Kelebihan Saringan AirDoc:*
{offer_details}

📅 *Tekan pautan di bawah untuk maklumat penuh saringan & tempah slot masa anda:*
👉 {booking_link}

📍 PMG Pharmacy {branch}
{contact}

_(Nota: Perkhidmatan ini adalah saringan kesihatan sahaja dan bukan diagnosis perubatan.)_`,
      `{greeting} {name}, {semoga sentiasa sihat sejahtera|salam ceria} daripada Farmasis William di PMG Pharmacy {branch}! 🌿

Saya ingin berkongsi tentang *Saringan Kesihatan Retina & Salur Darah AirDoc* yang {pantas, selesa dan tanpa ubat titis mata|mengambil masa sekitar 5 minit sahaja tanpa kesakitan}. Amat sesuai dilakukan setahun sekali bagi dewasa yang menjaga kesihatan tekanan darah, kolesterol atau paras gula.

✨ *Apa yang termasuk:*
{offer_details}

🗓️ *Lihat maklumat lanjut & pilih slot temujanji anda di sini:*
👉 {booking_link}

📍 PMG Pharmacy {branch}
{contact}

_(Nota: Saringan kesihatan sahaja, bukan diagnosis perubatan.)_`
    ],
    en: [
      `{greeting} {name} 👋
Warm regards from Pharmacist William at PMG Pharmacy {branch}.

👁️ *Eyes: A Window to Your Health · Annual Retinal & Micro-Vessel Wellness Screening*

The retina is the only part of the body where tiny blood vessels can be viewed directly and non-invasively. An annual retinal wellness screening is especially worthwhile for adults who routinely monitor their blood pressure, cholesterol, or blood sugar.

✨ *AirDoc AI Retinal Screening Highlights:*
{offer_details}

📅 *Tap below to view full screening details and book your slot:*
👉 {booking_link}

📍 PMG Pharmacy {branch}
{contact}

_(Note: Wellness screening service only, not a medical diagnosis.)_`
    ]
  },
  customers: []
};

// ─── PRESET SEED DATA 5: JH NUTRITION® OXXYMAX — SENIOR CARE+ ONE DAY SPECIAL (28 DEC 2026, 489 UNIQUE CUSTOMERS) ───
const OXXYMAX_SENIORCARE_PRESET_CAMPAIGN = {
  id: 'oxxymax-seniorcare-28dec2026',
  name: 'JH NUTRITION® OXXYMAX — SENIOR CARE+ ONE DAY SPECIAL (28 DEC 2026)',
  productName: 'JH NUTRITION® OXXYMAX (20 Sachet x 10g)',
  productCode: '116075',
  defaultPrice: 88.8,
  promoPrice: 88.8,
  normalPrice: 108.8,
  packSize: '20 Sachet x 10g',
  bookingSlug: 'oxxymax',
  bookingEnabled: true,
  isPreset: true,
  createdAt: '2026-12-21T00:00:00.000Z',
  defaultLanguage: 'auto',
  defaultOfferDetails: '• Senior Care+ Exclusive (*NEW LOOK!*) — *ONE DAY SPECIAL RM88.80* (Normal RM108.80, Save RM20.00!)\n• 20 Sachet x 10g · Oxxynea® & Careflow® (22 fruits & vegetables) · Halal JAKIM & GMP\n• Senior Care+ 乐龄会员专属（全新包装）— 仅限一天特价 *RM88.80*（原价 RM108.80，立省 RM20.00！）',
  defaultOfferDetailsEn: '• Exclusive for *Senior Care+ Members* — *NEW LOOK!*\n• *ONE DAY SPECIAL:* ONLY *RM88.80/box* (20 Sachet x 10g · Normal RM108.80 — *Save RM20.00!*)\n• Natural Antioxidant Drink with *Oxxynea® & Careflow®* (22 fruits & vegetables) — supports immunity & senior wellness\n• Halal JAKIM & GMP Certified · While stocks last · _(T&C apply)_',
  defaultOfferDetailsBm: '• Promosi Eksklusif *Hari Senior Care+* — *WAJAH BAHARU!*\n• *TAWARAN 1 HARI SAHAJA:* HANYA *RM88.80 sekotak* (20 Sachet x 10g · Harga Asal RM108.80 — *Jimat RM20.00!*)\n• Minuman Antioksidan Semulajadi dengan *Oxxynea® & Careflow®* (22 jenis buah & sayur) — menyokong imuniti & kesihatan warga emas\n• Disahkan Halal JAKIM & GMP · Sementara stok masih ada · _(Tertakluk kepada terma & syarat)_',
  defaultOfferDetailsZh: '• *Senior Care+ 乐龄会员专属特惠* — *全新包装！*\n• *仅限一天限时特惠：* 现特价只需 *RM88.80/盒*（20包 x 10g · 原价 RM108.80 — *立省 RM20.00！*）\n• 富含天然抗氧化成分 *Oxxynea® & Careflow®*（22种蔬果精华），提升长者免疫力、延缓衰老\n• Halal JAKIM & GMP 认证 · 售完即止 · _(须符合条款与条件)_',
  defaultPromoPeriod: '28 Dec 2026 (Monday / Isnin) — 1 HARI SAHAJA | 2026年12月28日（星期一）— 仅限一天',
  defaultPromoPeriodBm: '28 Disember 2026 (Isnin) — 1 HARI SAHAJA (Hari Senior Care+)',
  defaultPromoPeriodEn: '28 December 2026 (Monday) — ONE DAY ONLY (Senior Care+ Day)',
  defaultPromoPeriodZh: '2026年12月28日（星期一）— 仅限一天（Senior Care+ 专属特惠日）',
  defaultPosterUrlBm: 'assets/oxxymax-seniorcare-dec2026.jpg',
  defaultPosterNameBm: 'oxxymax-seniorcare-dec2026.jpg',
  defaultPosterUrlZh: 'assets/oxxymax-seniorcare-dec2026.jpg',
  defaultPosterNameZh: 'oxxymax-seniorcare-dec2026.jpg',
  customers: [{"id":"OX_CUST_1","name":"DIANA ANAK JONATAN","phone":"60198799639","totalQty":17,"totalSpent":93.5,"lastDate":"2026-12-20","firstDate":"2026-06-24","salespersons":[],"history":[{"date":"2026-12-20","qty":10,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-06-24","qty":7,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_2","name":"LU GUANG BO","phone":"60105471986","totalQty":6,"totalSpent":33,"lastDate":"2026-12-20","firstDate":"2026-12-20","salespersons":[],"history":[{"date":"2026-12-20","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_3","name":"PETRUS","phone":"601116148931","totalQty":2,"totalSpent":11,"lastDate":"2026-12-20","firstDate":"2026-12-20","salespersons":[],"history":[{"date":"2026-12-20","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_4","name":"CHAI KOH KEE","phone":"60168890758","totalQty":10,"totalSpent":55,"lastDate":"2026-12-19","firstDate":"2026-12-19","salespersons":[],"history":[{"date":"2026-12-19","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_5","name":"MOHAMAD NOR BIN DAWI","phone":"601160927352","totalQty":4,"totalSpent":22,"lastDate":"2026-12-19","firstDate":"2026-12-19","salespersons":[],"history":[{"date":"2026-12-19","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_6","name":"YUEN PEI LING","phone":"60168977396","totalQty":5,"totalSpent":27.5,"lastDate":"2026-12-18","firstDate":"2026-12-18","salespersons":[],"history":[{"date":"2026-12-18","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_7","name":"LAI CHOW MUI","phone":"60198877111","totalQty":4,"totalSpent":22,"lastDate":"2026-12-18","firstDate":"2026-12-18","salespersons":[],"history":[{"date":"2026-12-18","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_8","name":"VOON JAN FOON","phone":"60166512699","totalQty":2,"totalSpent":291,"lastDate":"2026-12-16","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-12-16","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-08-13","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_9","name":"AIDA ANAK BAHAK","phone":"60135750115","totalQty":6,"totalSpent":33,"lastDate":"2026-12-16","firstDate":"2026-12-16","salespersons":[],"history":[{"date":"2026-12-16","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_10","name":"CHONG TED CHANG","phone":"60138482238","totalQty":4,"totalSpent":22,"lastDate":"2026-12-16","firstDate":"2026-12-16","salespersons":[],"history":[{"date":"2026-12-16","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_11","name":"AIDA ANAK BAHAK","phone":"60128948986","totalQty":3,"totalSpent":16.5,"lastDate":"2026-12-16","firstDate":"2026-12-16","salespersons":[],"history":[{"date":"2026-12-16","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_12","name":"SITI MURNIRA","phone":"60163828339","totalQty":4,"totalSpent":115.5,"lastDate":"2026-12-15","firstDate":"2026-07-11","salespersons":[],"history":[{"date":"2026-12-15","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-10-25","qty":1,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-11","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_13","name":"KUAN CHIA HUA","phone":"60146835376","totalQty":1,"totalSpent":99,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_14","name":"IRENCE WONG","phone":"60198178099","totalQty":1,"totalSpent":99,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_15","name":"LEONG AH LING","phone":"601140328681","totalQty":1,"totalSpent":99,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_16","name":"JONG CHEE FHEN","phone":"60128898218","totalQty":1,"totalSpent":99,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_17","name":"SANDII MARIE ANAK DIHED TOMMY","phone":"60163130559","totalQty":10,"totalSpent":55,"lastDate":"2026-12-15","firstDate":"2026-08-22","salespersons":[],"history":[{"date":"2026-12-15","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-22","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_18","name":"CHAI CHAW KIEN","phone":"60198281279","totalQty":8,"totalSpent":44,"lastDate":"2026-12-15","firstDate":"2026-07-12","salespersons":[],"history":[{"date":"2026-12-15","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-12","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_19","name":"BONG JING TING","phone":"60178698803","totalQty":6,"totalSpent":33,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_20","name":"TAY BAK LAN","phone":"60138281995","totalQty":6,"totalSpent":33,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_21","name":"SEBON BIN LINCHAI","phone":"60143944233","totalQty":5,"totalSpent":27.5,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_22","name":"JAMA'YAH BINTI PIEE","phone":"60142665137","totalQty":5,"totalSpent":27.5,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_23","name":"LIEW YEN THENG","phone":"60165204989","totalQty":5,"totalSpent":27.5,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_24","name":"RICKY","phone":"60147986229","totalQty":4,"totalSpent":22,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_25","name":"BONG AI PHING","phone":"60143947847","totalQty":4,"totalSpent":22,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_26","name":"ROHANI BINTI SHARBINI","phone":"60172879794","totalQty":4,"totalSpent":22,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_27","name":"DORIS KIU SIAO LUNG","phone":"60109632200","totalQty":2,"totalSpent":11,"lastDate":"2026-12-15","firstDate":"2026-12-15","salespersons":[],"history":[{"date":"2026-12-15","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_28","name":"SANCHEZ ANECITO GUNIDA","phone":"601116018210","totalQty":6,"totalSpent":313.5,"lastDate":"2026-12-14","firstDate":"2026-07-30","salespersons":[],"history":[{"date":"2026-12-14","qty":3,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-17","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-08-12","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-07-30","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_29","name":"BONG SHEAU HUEY","phone":"60138046810","totalQty":1,"totalSpent":192,"lastDate":"2026-12-14","firstDate":"2026-12-14","salespersons":[],"history":[{"date":"2026-12-14","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_30","name":"CHAI XIANG RONG","phone":"601118988344","totalQty":10,"totalSpent":55,"lastDate":"2026-12-14","firstDate":"2026-12-14","salespersons":[],"history":[{"date":"2026-12-14","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_31","name":"CHOO YEW SOON","phone":"60128873962","totalQty":10,"totalSpent":55,"lastDate":"2026-12-14","firstDate":"2026-12-14","salespersons":[],"history":[{"date":"2026-12-14","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_32","name":"CHAN HUEY FEN","phone":"60168953366","totalQty":9,"totalSpent":49.5,"lastDate":"2026-12-14","firstDate":"2026-12-10","salespersons":[],"history":[{"date":"2026-12-14","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-12-10","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_33","name":"NG SIEW FOONG","phone":"60128581788","totalQty":3,"totalSpent":16.5,"lastDate":"2026-12-14","firstDate":"2026-12-12","salespersons":[],"history":[{"date":"2026-12-14","qty":1,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-12-12","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_34","name":"CHRISTINA NGU SUI WOON","phone":"60168598310","totalQty":3,"totalSpent":16.5,"lastDate":"2026-12-14","firstDate":"2026-12-14","salespersons":[],"history":[{"date":"2026-12-14","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_35","name":"TING GING HU","phone":"60168857718","totalQty":9,"totalSpent":49.5,"lastDate":"2026-12-13","firstDate":"2026-10-11","salespersons":[],"history":[{"date":"2026-12-13","qty":5,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-11","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_36","name":"CHIN SOON CH'ZE","phone":"601110519928","totalQty":6,"totalSpent":33,"lastDate":"2026-12-13","firstDate":"2026-12-13","salespersons":[],"history":[{"date":"2026-12-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_37","name":"ELGEN PACURE CALDJO","phone":"601125100312","totalQty":4,"totalSpent":22,"lastDate":"2026-12-13","firstDate":"2026-12-13","salespersons":[],"history":[{"date":"2026-12-13","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_38","name":"LIEW KIU FOO","phone":"60138085618","totalQty":6,"totalSpent":774,"lastDate":"2026-12-12","firstDate":"2026-08-21","salespersons":[],"history":[{"date":"2026-12-12","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-12-12","qty":1,"price":96,"pack":"116075 - BOX20"},{"date":"2026-12-12","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-12-12","qty":1,"price":96,"pack":"116075 - BOX20"},{"date":"2026-12-12","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-08-21","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_39","name":"CHEN SOO LEONG","phone":"60103497273","totalQty":3,"totalSpent":203.5,"lastDate":"2026-12-12","firstDate":"2026-10-16","salespersons":[],"history":[{"date":"2026-12-12","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-10-16","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-10-16","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_40","name":"CHANG PAO JING","phone":"601110500518","totalQty":10,"totalSpent":55,"lastDate":"2026-12-12","firstDate":"2026-12-12","salespersons":[],"history":[{"date":"2026-12-12","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_41","name":"LING HSU HUNG","phone":"601165135858","totalQty":10,"totalSpent":55,"lastDate":"2026-12-12","firstDate":"2026-12-12","salespersons":[],"history":[{"date":"2026-12-12","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_42","name":"CHEW FUI CHIN","phone":"60168922182","totalQty":10,"totalSpent":55,"lastDate":"2026-12-12","firstDate":"2026-12-12","salespersons":[],"history":[{"date":"2026-12-12","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_43","name":"VOON LEE FONG","phone":"60162175279","totalQty":9,"totalSpent":49.5,"lastDate":"2026-12-12","firstDate":"2026-08-28","salespersons":[],"history":[{"date":"2026-12-12","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-24","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-28","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_44","name":"CHEE SONG YEN","phone":"601131936584","totalQty":5,"totalSpent":27.5,"lastDate":"2026-12-12","firstDate":"2026-12-12","salespersons":[],"history":[{"date":"2026-12-12","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_45","name":"YONG JUK CHOON","phone":"60198169838","totalQty":5,"totalSpent":27.5,"lastDate":"2026-12-12","firstDate":"2026-12-12","salespersons":[],"history":[{"date":"2026-12-12","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_46","name":"ANNABEL ANAK FRANCIS","phone":"60148773234","totalQty":4,"totalSpent":22,"lastDate":"2026-12-12","firstDate":"2026-12-12","salespersons":[],"history":[{"date":"2026-12-12","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_47","name":"KUEH KWONG HIAN","phone":"60198887649","totalQty":10,"totalSpent":55,"lastDate":"2026-12-11","firstDate":"2026-12-11","salespersons":[],"history":[{"date":"2026-12-11","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_48","name":"RENI ANAK MUNJAP","phone":"60168095443","totalQty":5,"totalSpent":27.5,"lastDate":"2026-12-11","firstDate":"2026-08-17","salespersons":[],"history":[{"date":"2026-12-11","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-17","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_49","name":"JOANA ANAK JIHIP","phone":"60109782419","totalQty":4,"totalSpent":22,"lastDate":"2026-12-11","firstDate":"2026-12-11","salespersons":[],"history":[{"date":"2026-12-11","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_50","name":"ROSELIND ANAK UNSA","phone":"601119735233","totalQty":4,"totalSpent":22,"lastDate":"2026-12-11","firstDate":"2026-12-11","salespersons":[],"history":[{"date":"2026-12-11","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_51","name":"ZAMBERI BIN RAZALI","phone":"60138940448","totalQty":3,"totalSpent":16.5,"lastDate":"2026-12-11","firstDate":"2026-12-11","salespersons":[],"history":[{"date":"2026-12-11","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_52","name":"HO KIM YEN","phone":"60162972598","totalQty":2,"totalSpent":11,"lastDate":"2026-12-11","firstDate":"2026-12-11","salespersons":[],"history":[{"date":"2026-12-11","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_53","name":"CHONG FOO CHONG","phone":"60198789727","totalQty":9,"totalSpent":49.5,"lastDate":"2026-12-10","firstDate":"2026-07-10","salespersons":[],"history":[{"date":"2026-12-10","qty":5,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-10","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_54","name":"NG SIAU FUI","phone":"60178024831","totalQty":5,"totalSpent":27.5,"lastDate":"2026-12-10","firstDate":"2026-12-10","salespersons":[],"history":[{"date":"2026-12-10","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_55","name":"MARCONI ANAK STEPHEN JONE","phone":"60148985592","totalQty":4,"totalSpent":22,"lastDate":"2026-12-10","firstDate":"2026-12-10","salespersons":[],"history":[{"date":"2026-12-10","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_56","name":"SIM HENG CHOO","phone":"60194724742","totalQty":1,"totalSpent":99,"lastDate":"2026-11-30","firstDate":"2026-11-30","salespersons":[],"history":[{"date":"2026-11-30","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_57","name":"THEN FOONG CHOO","phone":"60178051985","totalQty":1,"totalSpent":99,"lastDate":"2026-11-30","firstDate":"2026-11-30","salespersons":[],"history":[{"date":"2026-11-30","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_58","name":"CHIN HWEE CHUI","phone":"60138307076","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-30","firstDate":"2026-11-30","salespersons":[],"history":[{"date":"2026-11-30","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_59","name":"SUPANDI","phone":"601121874738","totalQty":4,"totalSpent":22,"lastDate":"2026-11-30","firstDate":"2026-11-30","salespersons":[],"history":[{"date":"2026-11-30","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_60","name":"LAI SIN ANAK NYANGUT","phone":"60178107042","totalQty":2,"totalSpent":11,"lastDate":"2026-11-30","firstDate":"2026-11-30","salespersons":[],"history":[{"date":"2026-11-30","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_61","name":"LAM KIM YUN","phone":"60128052021","totalQty":10,"totalSpent":55,"lastDate":"2026-11-29","firstDate":"2026-11-29","salespersons":[],"history":[{"date":"2026-11-29","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_62","name":"SERUJI BIN MUSA","phone":"60138445402","totalQty":10,"totalSpent":55,"lastDate":"2026-11-29","firstDate":"2026-11-29","salespersons":[],"history":[{"date":"2026-11-29","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_63","name":"CHAI KHO HIUNG","phone":"60138822118","totalQty":10,"totalSpent":55,"lastDate":"2026-11-29","firstDate":"2026-11-29","salespersons":[],"history":[{"date":"2026-11-29","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_64","name":"NGELINGKONG ANAK RINGKAI","phone":"601115811449","totalQty":4,"totalSpent":22,"lastDate":"2026-11-29","firstDate":"2026-11-29","salespersons":[],"history":[{"date":"2026-11-29","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_65","name":"RENA AK MAPIE","phone":"60132191754","totalQty":3,"totalSpent":16.5,"lastDate":"2026-11-29","firstDate":"2026-11-29","salespersons":[],"history":[{"date":"2026-11-29","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_66","name":"CHOO TECK FUNG","phone":"60128842988","totalQty":1,"totalSpent":5.5,"lastDate":"2026-11-29","firstDate":"2026-11-29","salespersons":[],"history":[{"date":"2026-11-29","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_67","name":"CHIN AI YIN","phone":"60168692220","totalQty":1,"totalSpent":99,"lastDate":"2026-11-28","firstDate":"2026-11-28","salespersons":[],"history":[{"date":"2026-11-28","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_68","name":"CHING HON VUI","phone":"60168951821","totalQty":10,"totalSpent":55,"lastDate":"2026-11-28","firstDate":"2026-11-28","salespersons":[],"history":[{"date":"2026-11-28","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_69","name":"BONG GIN TECK","phone":"60168951002","totalQty":6,"totalSpent":33,"lastDate":"2026-11-28","firstDate":"2026-11-28","salespersons":[],"history":[{"date":"2026-11-28","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_70","name":"KIEW WEE PING","phone":"60168868574","totalQty":6,"totalSpent":33,"lastDate":"2026-11-28","firstDate":"2026-11-28","salespersons":[],"history":[{"date":"2026-11-28","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_71","name":"SURIANI BINTI LET","phone":"60128751450","totalQty":4,"totalSpent":22,"lastDate":"2026-11-28","firstDate":"2026-11-28","salespersons":[],"history":[{"date":"2026-11-28","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_72","name":"CHUNG SIAW KANG","phone":"60198564293","totalQty":4,"totalSpent":22,"lastDate":"2026-11-28","firstDate":"2026-11-28","salespersons":[],"history":[{"date":"2026-11-28","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_73","name":"WONG NGIE CHING","phone":"60198391522","totalQty":1,"totalSpent":5.5,"lastDate":"2026-11-28","firstDate":"2026-11-28","salespersons":[],"history":[{"date":"2026-11-28","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_74","name":"CHONG TED ONN","phone":"60198150111","totalQty":5,"totalSpent":121,"lastDate":"2026-11-27","firstDate":"2026-11-25","salespersons":[],"history":[{"date":"2026-11-27","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-11-25","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_75","name":"WONG SIEW FANG","phone":"60168565514","totalQty":1,"totalSpent":99,"lastDate":"2026-11-27","firstDate":"2026-11-27","salespersons":[],"history":[{"date":"2026-11-27","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_76","name":"VONG JAN FUI","phone":"60198881804","totalQty":6,"totalSpent":33,"lastDate":"2026-11-27","firstDate":"2026-11-11","salespersons":[],"history":[{"date":"2026-11-27","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-11-11","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_77","name":"NGUI HUA POH","phone":"60198269591","totalQty":6,"totalSpent":33,"lastDate":"2026-11-27","firstDate":"2026-11-27","salespersons":[],"history":[{"date":"2026-11-27","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_78","name":"GAIE ANAK UJAN","phone":"60149484538","totalQty":4,"totalSpent":22,"lastDate":"2026-11-27","firstDate":"2026-11-27","salespersons":[],"history":[{"date":"2026-11-27","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_79","name":"TAN YI YANG","phone":"60169150524","totalQty":3,"totalSpent":16.5,"lastDate":"2026-11-27","firstDate":"2026-10-17","salespersons":[],"history":[{"date":"2026-11-27","qty":1,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-17","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_80","name":"CHAN YII PENG","phone":"60138800383","totalQty":2,"totalSpent":11,"lastDate":"2026-11-27","firstDate":"2026-11-27","salespersons":[],"history":[{"date":"2026-11-27","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_81","name":"TAN POH KING","phone":"60168099313","totalQty":3,"totalSpent":483,"lastDate":"2026-11-26","firstDate":"2026-11-26","salespersons":[],"history":[{"date":"2026-11-26","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-11-26","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-11-26","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_82","name":"MUHAMAD ALIF BIN OSMAN","phone":"60178576315","totalQty":44,"totalSpent":242,"lastDate":"2026-11-26","firstDate":"2026-07-11","salespersons":[],"history":[{"date":"2026-11-26","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-11-10","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-23","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-12","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-09-25","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-09-17","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_83","name":"JONG PEI CHOO","phone":"60146936922","totalQty":10,"totalSpent":103.9,"lastDate":"2026-11-26","firstDate":"2026-08-14","salespersons":[],"history":[{"date":"2026-11-26","qty":5,"price":3.6,"pack":"116075 - SAC"},{"date":"2026-11-16","qty":1,"price":71.5,"pack":"116075 - BOX20"},{"date":"2026-10-21","qty":3,"price":3.6,"pack":"116075 - SAC"},{"date":"2026-08-14","qty":1,"price":3.6,"pack":"116075 - SAC"}]},{"id":"OX_CUST_84","name":"LIM KEE SAN","phone":"60138168802","totalQty":1,"totalSpent":99,"lastDate":"2026-11-26","firstDate":"2026-11-26","salespersons":[],"history":[{"date":"2026-11-26","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_85","name":"RAHMAH BINTI MADINK","phone":"60128925368","totalQty":10,"totalSpent":55,"lastDate":"2026-11-26","firstDate":"2026-11-26","salespersons":[],"history":[{"date":"2026-11-26","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_86","name":"TIAN FATT MIN @ TIAN FATT MING","phone":"60168596992","totalQty":6,"totalSpent":33,"lastDate":"2026-11-26","firstDate":"2026-11-26","salespersons":[],"history":[{"date":"2026-11-26","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_87","name":"ONG FANG THIEN","phone":"60168788015","totalQty":4,"totalSpent":22,"lastDate":"2026-11-26","firstDate":"2026-11-26","salespersons":[],"history":[{"date":"2026-11-26","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_88","name":"KRISTINE ALICE ANAK JESY","phone":"60128542229","totalQty":1,"totalSpent":99,"lastDate":"2026-11-25","firstDate":"2026-11-25","salespersons":[],"history":[{"date":"2026-11-25","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_89","name":"LIEW CHAI SIA","phone":"60138088686","totalQty":1,"totalSpent":99,"lastDate":"2026-11-25","firstDate":"2026-11-25","salespersons":[],"history":[{"date":"2026-11-25","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_90","name":"KONG SIEW MEI","phone":"60168953774","totalQty":6,"totalSpent":33,"lastDate":"2026-11-25","firstDate":"2026-11-25","salespersons":[],"history":[{"date":"2026-11-25","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_91","name":"ELLENCY AREN AJUN ANAK AJOI","phone":"60139535279","totalQty":4,"totalSpent":22,"lastDate":"2026-11-25","firstDate":"2026-11-25","salespersons":[],"history":[{"date":"2026-11-25","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_92","name":"TERESA LINANG","phone":"601112039366","totalQty":57,"totalSpent":407,"lastDate":"2026-11-24","firstDate":"2026-08-11","salespersons":[],"history":[{"date":"2026-11-24","qty":7,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-22","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-15","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-09-25","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-09-19","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-09-11","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_93","name":"LEE TING BIU","phone":"60198776739","totalQty":3,"totalSpent":390,"lastDate":"2026-11-24","firstDate":"2026-07-23","salespersons":[],"history":[{"date":"2026-11-24","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-11-24","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-07-23","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_94","name":"SHAHMINAN BIN ASH'ADI","phone":"60124228608","totalQty":43,"totalSpent":236.5,"lastDate":"2026-11-24","firstDate":"2026-06-28","salespersons":[],"history":[{"date":"2026-11-24","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-11-17","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-22","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-19","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-16","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-15","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_95","name":"THIAN CHIAN YIH","phone":"60109247591","totalQty":4,"totalSpent":22,"lastDate":"2026-11-24","firstDate":"2026-11-24","salespersons":[],"history":[{"date":"2026-11-24","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_96","name":"JOTO ANAK TAGAU","phone":"60138227431","totalQty":4,"totalSpent":22,"lastDate":"2026-11-24","firstDate":"2026-11-24","salespersons":[],"history":[{"date":"2026-11-24","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_97","name":"MUHAMAD SYAZWAN KELVIN","phone":"60102089499","totalQty":3,"totalSpent":16.5,"lastDate":"2026-11-24","firstDate":"2026-11-24","salespersons":[],"history":[{"date":"2026-11-24","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_98","name":"LEONG AH CHOI","phone":"60162123856","totalQty":14,"totalSpent":77,"lastDate":"2026-11-23","firstDate":"2026-10-11","salespersons":[],"history":[{"date":"2026-11-23","qty":10,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-11","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_99","name":"DIYUP ANAK RANGIYO","phone":"60138223189","totalQty":6,"totalSpent":33,"lastDate":"2026-11-23","firstDate":"2026-11-23","salespersons":[],"history":[{"date":"2026-11-23","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_100","name":"FONG SIAW HUI","phone":"60109830383","totalQty":4,"totalSpent":22,"lastDate":"2026-11-23","firstDate":"2026-11-23","salespersons":[],"history":[{"date":"2026-11-23","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_101","name":"THIAN TZE KANG","phone":"60168092046","totalQty":20,"totalSpent":110,"lastDate":"2026-11-22","firstDate":"2026-07-26","salespersons":[],"history":[{"date":"2026-11-22","qty":3,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-30","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-27","qty":5,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-31","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-26","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_102","name":"CHOO JUNG NAM","phone":"60128959197","totalQty":1,"totalSpent":99,"lastDate":"2026-11-22","firstDate":"2026-11-22","salespersons":[],"history":[{"date":"2026-11-22","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_103","name":"LAW KHOON FATT","phone":"60138231998","totalQty":4,"totalSpent":22,"lastDate":"2026-11-22","firstDate":"2026-11-22","salespersons":[],"history":[{"date":"2026-11-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_104","name":"THIEN SIZE YONG","phone":"60138159916","totalQty":4,"totalSpent":22,"lastDate":"2026-11-22","firstDate":"2026-11-22","salespersons":[],"history":[{"date":"2026-11-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_105","name":"THIAN KA FOOK","phone":"60138262216","totalQty":4,"totalSpent":22,"lastDate":"2026-11-22","firstDate":"2026-11-22","salespersons":[],"history":[{"date":"2026-11-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_106","name":"LILY KOU","phone":"60162896406","totalQty":1,"totalSpent":99,"lastDate":"2026-11-21","firstDate":"2026-11-21","salespersons":[],"history":[{"date":"2026-11-21","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_107","name":"WONG SIE KIONG","phone":"60165754243","totalQty":6,"totalSpent":33,"lastDate":"2026-11-21","firstDate":"2026-11-21","salespersons":[],"history":[{"date":"2026-11-21","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_108","name":"SIM MING CHUI","phone":"60143932603","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-21","firstDate":"2026-11-10","salespersons":[],"history":[{"date":"2026-11-21","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-11-10","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_109","name":"AGUSTINUS","phone":"601114042279","totalQty":4,"totalSpent":22,"lastDate":"2026-11-21","firstDate":"2026-11-21","salespersons":[],"history":[{"date":"2026-11-21","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_110","name":"VICTORIA IMAS ANAK PETER","phone":"601115861599","totalQty":10,"totalSpent":55,"lastDate":"2026-11-20","firstDate":"2026-11-20","salespersons":[],"history":[{"date":"2026-11-20","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_111","name":"CHAI SIEW NGO","phone":"60168783596","totalQty":4,"totalSpent":22,"lastDate":"2026-11-20","firstDate":"2026-11-20","salespersons":[],"history":[{"date":"2026-11-20","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_112","name":"JIMMY ANAK SAWAI","phone":"60165722133","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-19","firstDate":"2026-11-19","salespersons":[],"history":[{"date":"2026-11-19","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_113","name":"MISNA BINTI HJ ABANG HASSIM","phone":"60137466026","totalQty":4,"totalSpent":22,"lastDate":"2026-11-19","firstDate":"2026-11-19","salespersons":[],"history":[{"date":"2026-11-19","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_114","name":"JELIN ANAK NANING","phone":"60199719006","totalQty":4,"totalSpent":22,"lastDate":"2026-11-19","firstDate":"2026-11-19","salespersons":[],"history":[{"date":"2026-11-19","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_115","name":"PHUI FONG MOI","phone":"60198799644","totalQty":3,"totalSpent":16.5,"lastDate":"2026-11-19","firstDate":"2026-11-19","salespersons":[],"history":[{"date":"2026-11-19","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_116","name":"JONG JOON KHION","phone":"60182257854","totalQty":7,"totalSpent":38.5,"lastDate":"2026-11-18","firstDate":"2026-11-16","salespersons":[],"history":[{"date":"2026-11-18","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-11-16","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_117","name":"TIONG KIM MING","phone":"60198356380","totalQty":6,"totalSpent":33,"lastDate":"2026-11-18","firstDate":"2026-11-18","salespersons":[],"history":[{"date":"2026-11-18","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_118","name":"SHIRLEY LAU CHING CHING","phone":"60168707039","totalQty":2,"totalSpent":11,"lastDate":"2026-11-18","firstDate":"2026-11-18","salespersons":[],"history":[{"date":"2026-11-18","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_119","name":"ANTHONY ANAK MELINA","phone":"60174208398","totalQty":2,"totalSpent":11,"lastDate":"2026-11-18","firstDate":"2026-11-18","salespersons":[],"history":[{"date":"2026-11-18","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_120","name":"TSAI SIAT CHIN","phone":"60168675423","totalQty":10,"totalSpent":55,"lastDate":"2026-11-17","firstDate":"2026-07-12","salespersons":[],"history":[{"date":"2026-11-17","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_121","name":"GOH MEI FATT","phone":"601123027545","totalQty":8,"totalSpent":44,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":8,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_122","name":"ELVIN WONG CHENG SENG","phone":"60168867533","totalQty":6,"totalSpent":33,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_123","name":"SADIAN","phone":"601124110622","totalQty":6,"totalSpent":33,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_124","name":"FIDELIS ANAK MOTY","phone":"601125245841","totalQty":4,"totalSpent":22,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_125","name":"HARDI ANAK TUAN","phone":"60179602175","totalQty":4,"totalSpent":22,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_126","name":"CHANG ANN CHI","phone":"60168899513","totalQty":4,"totalSpent":22,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_127","name":"STEVEN VOON BOO SHIUN","phone":"60103640083","totalQty":4,"totalSpent":22,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_128","name":"GOH LONG TONG","phone":"60186646233","totalQty":4,"totalSpent":22,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_129","name":"LEE FUI CHIEW","phone":"60138951182","totalQty":2,"totalSpent":11,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_130","name":"KEDENY ANAK KENDAWANG","phone":"60138115177","totalQty":2,"totalSpent":11,"lastDate":"2026-11-17","firstDate":"2026-11-17","salespersons":[],"history":[{"date":"2026-11-17","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_131","name":"HERWIN ANAK GOEP","phone":"60193610419","totalQty":6,"totalSpent":33,"lastDate":"2026-11-16","firstDate":"2026-08-26","salespersons":[],"history":[{"date":"2026-11-16","qty":3,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-26","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_132","name":"SUJUS ANAK RIWAN","phone":"60138885111","totalQty":6,"totalSpent":33,"lastDate":"2026-11-16","firstDate":"2026-11-16","salespersons":[],"history":[{"date":"2026-11-16","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_133","name":"LAI MIN CHIUNG","phone":"60168965196","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-16","firstDate":"2026-11-16","salespersons":[],"history":[{"date":"2026-11-16","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_134","name":"CHAI QIAN HUI","phone":"601126443193","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-16","firstDate":"2026-11-16","salespersons":[],"history":[{"date":"2026-11-16","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_135","name":"LEN ANAK RUJAH","phone":"601125029963","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-16","firstDate":"2026-11-16","salespersons":[],"history":[{"date":"2026-11-16","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_136","name":"KENANG ANAK TOHAK","phone":"60165195737","totalQty":4,"totalSpent":22,"lastDate":"2026-11-16","firstDate":"2026-11-16","salespersons":[],"history":[{"date":"2026-11-16","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_137","name":"LEE FHU SIN","phone":"60198891806","totalQty":4,"totalSpent":22,"lastDate":"2026-11-16","firstDate":"2026-11-16","salespersons":[],"history":[{"date":"2026-11-16","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_138","name":"GAN JIT SIN","phone":"60168701301","totalQty":1,"totalSpent":99,"lastDate":"2026-11-15","firstDate":"2026-11-15","salespersons":[],"history":[{"date":"2026-11-15","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_139","name":"BONG LEE FAH","phone":"60168889700","totalQty":10,"totalSpent":55,"lastDate":"2026-11-15","firstDate":"2026-11-15","salespersons":[],"history":[{"date":"2026-11-15","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_140","name":"SPENCER ANAK HILLIE","phone":"601126063721","totalQty":10,"totalSpent":55,"lastDate":"2026-11-15","firstDate":"2026-11-15","salespersons":[],"history":[{"date":"2026-11-15","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_141","name":"SIONG KING HOI","phone":"60168658889","totalQty":6,"totalSpent":33,"lastDate":"2026-11-15","firstDate":"2026-11-15","salespersons":[],"history":[{"date":"2026-11-15","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_142","name":"SUN LI YING","phone":"60178398633","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-15","firstDate":"2026-11-15","salespersons":[],"history":[{"date":"2026-11-15","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_143","name":"MANDOR BIN BLEH","phone":"60178583971","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-15","firstDate":"2026-11-15","salespersons":[],"history":[{"date":"2026-11-15","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_144","name":"KHOO SIEW CHEN","phone":"60128482980","totalQty":4,"totalSpent":22,"lastDate":"2026-11-15","firstDate":"2026-11-15","salespersons":[],"history":[{"date":"2026-11-15","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_145","name":"LIZAM BIN SUHAILI","phone":"60146918172","totalQty":14,"totalSpent":77,"lastDate":"2026-11-14","firstDate":"2026-10-14","salespersons":[],"history":[{"date":"2026-11-14","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-27","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-14","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_146","name":"TANG FAH KWONG","phone":"60135671638","totalQty":11,"totalSpent":60.5,"lastDate":"2026-11-14","firstDate":"2026-06-22","salespersons":[],"history":[{"date":"2026-11-14","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-09-24","qty":3,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-06-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_147","name":"HON JIN SIONG","phone":"60194860709","totalQty":10,"totalSpent":55,"lastDate":"2026-11-14","firstDate":"2026-11-14","salespersons":[],"history":[{"date":"2026-11-14","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_148","name":"WONG CHAI LING","phone":"60109662229","totalQty":10,"totalSpent":55,"lastDate":"2026-11-14","firstDate":"2026-11-14","salespersons":[],"history":[{"date":"2026-11-14","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_149","name":"MARTAIB SOLEH TONAT","phone":"601169824573","totalQty":6,"totalSpent":33,"lastDate":"2026-11-14","firstDate":"2026-11-14","salespersons":[],"history":[{"date":"2026-11-14","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_150","name":"ALBERT DAVIDSON ANAK SIMAYU","phone":"60198664898","totalQty":6,"totalSpent":33,"lastDate":"2026-11-14","firstDate":"2026-11-14","salespersons":[],"history":[{"date":"2026-11-14","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_151","name":"NURHAFFIZA BINTI HALIM","phone":"60165791102","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-14","firstDate":"2026-11-14","salespersons":[],"history":[{"date":"2026-11-14","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_152","name":"ABANG BIN BUANG","phone":"601121861503","totalQty":2,"totalSpent":11,"lastDate":"2026-11-14","firstDate":"2026-11-14","salespersons":[],"history":[{"date":"2026-11-14","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_153","name":"BONG MIN CHON","phone":"60168994552","totalQty":5,"totalSpent":121,"lastDate":"2026-11-13","firstDate":"2026-07-22","salespersons":[],"history":[{"date":"2026-11-13","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-07-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_154","name":"STEVE PAULUS ANAK NYUNGKANG","phone":"60146719123","totalQty":10,"totalSpent":55,"lastDate":"2026-11-13","firstDate":"2026-11-13","salespersons":[],"history":[{"date":"2026-11-13","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_155","name":"SYLANA LENAN JELENGGAU","phone":"60109767914","totalQty":6,"totalSpent":33,"lastDate":"2026-11-13","firstDate":"2026-11-13","salespersons":[],"history":[{"date":"2026-11-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_156","name":"LIEW SHAU LEONG","phone":"60128079899","totalQty":1,"totalSpent":99,"lastDate":"2026-11-12","firstDate":"2026-11-12","salespersons":[],"history":[{"date":"2026-11-12","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_157","name":"THIAN YUNG CHIANG","phone":"60198546698","totalQty":6,"totalSpent":33,"lastDate":"2026-11-12","firstDate":"2026-11-12","salespersons":[],"history":[{"date":"2026-11-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_158","name":"NORMAH BINTI ABDULLAH","phone":"60128590947","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-12","firstDate":"2026-11-12","salespersons":[],"history":[{"date":"2026-11-12","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_159","name":"Loh Pei Lee","phone":"60189803293","totalQty":3,"totalSpent":390,"lastDate":"2026-11-11","firstDate":"2026-07-17","salespersons":[],"history":[{"date":"2026-11-11","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-08-12","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-07-17","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_160","name":"TRACY ANAK RAMLI","phone":"60128970820","totalQty":6,"totalSpent":33,"lastDate":"2026-11-11","firstDate":"2026-11-11","salespersons":[],"history":[{"date":"2026-11-11","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_161","name":"DANIEL GALANG","phone":"601136053390","totalQty":6,"totalSpent":33,"lastDate":"2026-11-11","firstDate":"2026-11-11","salespersons":[],"history":[{"date":"2026-11-11","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_162","name":"AZZELINAWATI BINTI MOHAMAD ISA","phone":"60138984653","totalQty":5,"totalSpent":27.5,"lastDate":"2026-11-11","firstDate":"2026-08-26","salespersons":[],"history":[{"date":"2026-11-11","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-26","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_163","name":"KIM STEPHANIE ANAK BODIN","phone":"60189837917","totalQty":4,"totalSpent":22,"lastDate":"2026-11-11","firstDate":"2026-11-11","salespersons":[],"history":[{"date":"2026-11-11","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_164","name":"MAZLAN URI BIN ROSDIN","phone":"60128939893","totalQty":4,"totalSpent":22,"lastDate":"2026-11-10","firstDate":"2026-11-10","salespersons":[],"history":[{"date":"2026-11-10","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_165","name":"NURASILAWATI BINTI FARDUS","phone":"60178526525","totalQty":4,"totalSpent":22,"lastDate":"2026-11-10","firstDate":"2026-11-10","salespersons":[],"history":[{"date":"2026-11-10","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_166","name":"CHEN LEE CHIN","phone":"60162278727","totalQty":11,"totalSpent":60.5,"lastDate":"2026-10-31","firstDate":"2026-07-22","salespersons":[],"history":[{"date":"2026-10-31","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-22","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_167","name":"Bongfookock","phone":"601110577592","totalQty":10,"totalSpent":55,"lastDate":"2026-10-31","firstDate":"2026-10-31","salespersons":[],"history":[{"date":"2026-10-31","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_168","name":"ESTHER HO YEE MEI","phone":"60186635442","totalQty":10,"totalSpent":55,"lastDate":"2026-10-31","firstDate":"2026-10-31","salespersons":[],"history":[{"date":"2026-10-31","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_169","name":"PIHLIP NG","phone":"60168572205","totalQty":2,"totalSpent":11,"lastDate":"2026-10-30","firstDate":"2026-10-30","salespersons":[],"history":[{"date":"2026-10-30","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_170","name":"LAI JUN KUI","phone":"60143985813","totalQty":6,"totalSpent":33,"lastDate":"2026-10-29","firstDate":"2026-10-29","salespersons":[],"history":[{"date":"2026-10-29","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_171","name":"CHRYSTALYNA ROSSITA EDIN","phone":"60143523458","totalQty":6,"totalSpent":33,"lastDate":"2026-10-29","firstDate":"2026-10-29","salespersons":[],"history":[{"date":"2026-10-29","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_172","name":"Kenix Ling Wang Yiing","phone":"60109698198","totalQty":8,"totalSpent":28.8,"lastDate":"2026-10-29","firstDate":"2026-08-23","salespersons":[],"history":[{"date":"2026-10-29","qty":2,"price":3.6,"pack":"116075 - SAC"},{"date":"2026-09-28","qty":3,"price":3.6,"pack":"116075 - SAC"},{"date":"2026-09-28","qty":2,"price":3.6,"pack":"116075 - SAC"},{"date":"2026-08-23","qty":1,"price":3.6,"pack":"116075 - SAC"}]},{"id":"OX_CUST_173","name":"NEO HOCK POH","phone":"60143311551","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-29","firstDate":"2026-09-30","salespersons":[],"history":[{"date":"2026-10-29","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-09-30","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_174","name":"ELYN KONG YII LING","phone":"601158951055","totalQty":2,"totalSpent":104.5,"lastDate":"2026-10-28","firstDate":"2026-10-28","salespersons":[],"history":[{"date":"2026-10-28","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-10-28","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_175","name":"CHAN YAW BENG","phone":"60146779535","totalQty":18,"totalSpent":99,"lastDate":"2026-10-27","firstDate":"2026-07-31","salespersons":[],"history":[{"date":"2026-10-27","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-24","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-14","qty":3,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-31","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_176","name":"JONG KEE KONG","phone":"60167318298","totalQty":4,"totalSpent":22,"lastDate":"2026-10-27","firstDate":"2026-10-27","salespersons":[],"history":[{"date":"2026-10-27","qty":1,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-27","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_177","name":"Ng Chin Choo","phone":"60168729975","totalQty":2,"totalSpent":198,"lastDate":"2026-10-26","firstDate":"2026-07-22","salespersons":[],"history":[{"date":"2026-10-26","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-07-22","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_178","name":"DAISY VELARIE SUYANG","phone":"60175067482","totalQty":6,"totalSpent":33,"lastDate":"2026-10-26","firstDate":"2026-10-26","salespersons":[],"history":[{"date":"2026-10-26","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_179","name":"CHONG NGIAK YONG","phone":"60168562383","totalQty":2,"totalSpent":384,"lastDate":"2026-10-25","firstDate":"2026-07-19","salespersons":[],"history":[{"date":"2026-10-25","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-07-19","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_180","name":"IRENE HO MEI MEI","phone":"60109823826","totalQty":1,"totalSpent":99,"lastDate":"2026-10-25","firstDate":"2026-10-25","salespersons":[],"history":[{"date":"2026-10-25","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_181","name":"VOON HON TECK","phone":"60168932229","totalQty":4,"totalSpent":22,"lastDate":"2026-10-25","firstDate":"2026-10-25","salespersons":[],"history":[{"date":"2026-10-25","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_182","name":"WOON SIE LIM","phone":"60168674813","totalQty":4,"totalSpent":22,"lastDate":"2026-10-25","firstDate":"2026-10-25","salespersons":[],"history":[{"date":"2026-10-25","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_183","name":"CHAI SHOON LEE","phone":"60198193265","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-25","firstDate":"2026-10-25","salespersons":[],"history":[{"date":"2026-10-25","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_184","name":"CHAI FUI KHOON","phone":"60168698656","totalQty":16,"totalSpent":88,"lastDate":"2026-10-24","firstDate":"2026-06-29","salespersons":[],"history":[{"date":"2026-10-24","qty":10,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-06-29","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_185","name":"LEE PEAK LING","phone":"60198177797","totalQty":10,"totalSpent":55,"lastDate":"2026-10-24","firstDate":"2026-10-24","salespersons":[],"history":[{"date":"2026-10-24","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_186","name":"YAP JUN FATT","phone":"60172107509","totalQty":10,"totalSpent":55,"lastDate":"2026-10-24","firstDate":"2026-10-24","salespersons":[],"history":[{"date":"2026-10-24","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_187","name":"ADVARINA ANAK ALDRIN","phone":"60132513656","totalQty":6,"totalSpent":33,"lastDate":"2026-10-24","firstDate":"2026-10-24","salespersons":[],"history":[{"date":"2026-10-24","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_188","name":"TING SEE TORNG","phone":"60128789944","totalQty":6,"totalSpent":33,"lastDate":"2026-10-24","firstDate":"2026-10-24","salespersons":[],"history":[{"date":"2026-10-24","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_189","name":"PATRICK ANAK SINKA","phone":"601119840883","totalQty":6,"totalSpent":33,"lastDate":"2026-10-24","firstDate":"2026-10-24","salespersons":[],"history":[{"date":"2026-10-24","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_190","name":"LIEW TZE CHIAN","phone":"601136966134","totalQty":4,"totalSpent":22,"lastDate":"2026-10-24","firstDate":"2026-10-24","salespersons":[],"history":[{"date":"2026-10-24","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_191","name":"PHU HUI CHIN","phone":"60146899999","totalQty":6,"totalSpent":33,"lastDate":"2026-10-23","firstDate":"2026-10-23","salespersons":[],"history":[{"date":"2026-10-23","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_192","name":"NOR HAYANTI BINTI AWI","phone":"60172591082","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-23","firstDate":"2026-10-23","salespersons":[],"history":[{"date":"2026-10-23","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_193","name":"TAN AI FEONG","phone":"60168533376","totalQty":2,"totalSpent":11,"lastDate":"2026-10-23","firstDate":"2026-10-23","salespersons":[],"history":[{"date":"2026-10-23","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_194","name":"Liew Fui Lan","phone":"60168841168","totalQty":1,"totalSpent":192,"lastDate":"2026-10-22","firstDate":"2026-10-22","salespersons":[],"history":[{"date":"2026-10-22","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_195","name":"WOON YEN JIN","phone":"60143926269","totalQty":6,"totalSpent":33,"lastDate":"2026-10-22","firstDate":"2026-10-22","salespersons":[],"history":[{"date":"2026-10-22","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_196","name":"MARY ANAK ALING","phone":"60103630707","totalQty":5,"totalSpent":27.5,"lastDate":"2026-10-22","firstDate":"2026-10-22","salespersons":[],"history":[{"date":"2026-10-22","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_197","name":"AHMAD TARMIZI BIN JAMALUDDIN","phone":"60128184540","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-22","firstDate":"2026-10-22","salespersons":[],"history":[{"date":"2026-10-22","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_198","name":"LAW SIE CHIONG","phone":"60178598688","totalQty":4,"totalSpent":115.5,"lastDate":"2026-10-21","firstDate":"2026-09-24","salespersons":[],"history":[{"date":"2026-10-21","qty":1,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-21","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-09-24","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_199","name":"PHANG CHING MEI","phone":"60198386729","totalQty":1,"totalSpent":99,"lastDate":"2026-10-21","firstDate":"2026-10-21","salespersons":[],"history":[{"date":"2026-10-21","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_200","name":"HARRISON ANAK KINCHANG","phone":"60192017857","totalQty":6,"totalSpent":33,"lastDate":"2026-10-21","firstDate":"2026-10-21","salespersons":[],"history":[{"date":"2026-10-21","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_201","name":"EDWINA KONG YAN YING","phone":"60109332118","totalQty":2,"totalSpent":11,"lastDate":"2026-10-21","firstDate":"2026-10-21","salespersons":[],"history":[{"date":"2026-10-21","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_202","name":"TING KWANG YU","phone":"60168763412","totalQty":1,"totalSpent":3.6,"lastDate":"2026-10-21","firstDate":"2026-10-21","salespersons":[],"history":[{"date":"2026-10-21","qty":1,"price":3.6,"pack":"116075 - SAC"}]},{"id":"OX_CUST_203","name":"PANG MII YAN","phone":"60138083525","totalQty":4,"totalSpent":22,"lastDate":"2026-10-20","firstDate":"2026-10-20","salespersons":[],"history":[{"date":"2026-10-20","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_204","name":"SULIARSIH WAHAZAR","phone":"601114494974","totalQty":4,"totalSpent":22,"lastDate":"2026-10-20","firstDate":"2026-10-20","salespersons":[],"history":[{"date":"2026-10-20","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_205","name":"LAI KIM CHOO","phone":"60168886983","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-20","firstDate":"2026-10-20","salespersons":[],"history":[{"date":"2026-10-20","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_206","name":"TO KIM LIU","phone":"60103430808","totalQty":1,"totalSpent":192,"lastDate":"2026-10-19","firstDate":"2026-10-19","salespersons":[],"history":[{"date":"2026-10-19","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_207","name":"OKTAVIA RINTA ANAK HENRY COLONIT","phone":"60168409700","totalQty":1,"totalSpent":99,"lastDate":"2026-10-19","firstDate":"2026-10-19","salespersons":[],"history":[{"date":"2026-10-19","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_208","name":"MOHAMAD BIN JOS PRI","phone":"60133000159","totalQty":8,"totalSpent":44,"lastDate":"2026-10-19","firstDate":"2026-10-19","salespersons":[],"history":[{"date":"2026-10-19","qty":8,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_209","name":"WILLIAN YII KAH HUI","phone":"601135678837","totalQty":6,"totalSpent":33,"lastDate":"2026-10-19","firstDate":"2026-10-19","salespersons":[],"history":[{"date":"2026-10-19","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_210","name":"MOHAMMAD FAIZAL BIN EFFENDI","phone":"60149035679","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-19","firstDate":"2026-10-19","salespersons":[],"history":[{"date":"2026-10-19","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_211","name":"Christina Lee Ying Ying","phone":"601125097968","totalQty":4,"totalSpent":14.4,"lastDate":"2026-10-19","firstDate":"2026-10-19","salespersons":[],"history":[{"date":"2026-10-19","qty":4,"price":3.6,"pack":"116075 - SAC"}]},{"id":"OX_CUST_212","name":"PETER ANAK GIHON","phone":"60142084339","totalQty":2,"totalSpent":11,"lastDate":"2026-10-19","firstDate":"2026-10-19","salespersons":[],"history":[{"date":"2026-10-19","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_213","name":"THIAN KIM LAN","phone":"601155587521","totalQty":16,"totalSpent":88,"lastDate":"2026-10-18","firstDate":"2026-08-16","salespersons":[],"history":[{"date":"2026-10-18","qty":10,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-16","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_214","name":"VUN JEW FAH","phone":"60128497998","totalQty":10,"totalSpent":55,"lastDate":"2026-10-18","firstDate":"2026-10-11","salespersons":[],"history":[{"date":"2026-10-18","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-10-11","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_215","name":"MOHAMAD SYUKRIN BIN ZAKARIA","phone":"60166542415","totalQty":6,"totalSpent":33,"lastDate":"2026-10-18","firstDate":"2026-10-18","salespersons":[],"history":[{"date":"2026-10-18","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_216","name":"EMDY ANAK NOID","phone":"60109802449","totalQty":4,"totalSpent":22,"lastDate":"2026-10-18","firstDate":"2026-10-18","salespersons":[],"history":[{"date":"2026-10-18","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_217","name":"TAN KANG YEW","phone":"60182039773","totalQty":2,"totalSpent":11,"lastDate":"2026-10-18","firstDate":"2026-10-18","salespersons":[],"history":[{"date":"2026-10-18","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_218","name":"CHAI SIEW KIM","phone":"60138058164","totalQty":6,"totalSpent":33,"lastDate":"2026-10-17","firstDate":"2026-10-17","salespersons":[],"history":[{"date":"2026-10-17","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_219","name":"LAW SIEW ENG","phone":"60163626818","totalQty":2,"totalSpent":11,"lastDate":"2026-10-17","firstDate":"2026-10-17","salespersons":[],"history":[{"date":"2026-10-17","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_220","name":"IRENE YU CHAI LING","phone":"60198986392","totalQty":6,"totalSpent":33,"lastDate":"2026-10-16","firstDate":"2026-10-16","salespersons":[],"history":[{"date":"2026-10-16","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_221","name":"JONG HUI FONG","phone":"60168559676","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-16","firstDate":"2026-10-16","salespersons":[],"history":[{"date":"2026-10-16","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_222","name":"LINCHAI ANAK MEDANG","phone":"60135001204","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-16","firstDate":"2026-10-16","salespersons":[],"history":[{"date":"2026-10-16","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_223","name":"CHOO KHIN SHOON","phone":"60149989928","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-16","firstDate":"2026-10-16","salespersons":[],"history":[{"date":"2026-10-16","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_224","name":"SYLVIA KOO","phone":"60128714886","totalQty":2,"totalSpent":11,"lastDate":"2026-10-16","firstDate":"2026-10-16","salespersons":[],"history":[{"date":"2026-10-16","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_225","name":"SUHARTI ANAK BIGIN","phone":"601119352830","totalQty":1,"totalSpent":5.5,"lastDate":"2026-10-16","firstDate":"2026-10-16","salespersons":[],"history":[{"date":"2026-10-16","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_226","name":"LIEW PEI JIN","phone":"60132475047","totalQty":1,"totalSpent":5.5,"lastDate":"2026-10-16","firstDate":"2026-10-16","salespersons":[],"history":[{"date":"2026-10-16","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_227","name":"CHAI NYAK NAH","phone":"60168828693","totalQty":6,"totalSpent":33,"lastDate":"2026-10-15","firstDate":"2026-10-15","salespersons":[],"history":[{"date":"2026-10-15","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_228","name":"NADILA SHAHIRA BINTI SARIFF","phone":"60107176035","totalQty":3,"totalSpent":16.5,"lastDate":"2026-10-15","firstDate":"2026-10-15","salespersons":[],"history":[{"date":"2026-10-15","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_229","name":"Hiew Tze Mui","phone":"60168765993","totalQty":1,"totalSpent":192,"lastDate":"2026-10-14","firstDate":"2026-10-14","salespersons":[],"history":[{"date":"2026-10-14","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_230","name":"wong chin wai","phone":"60167416211","totalQty":1,"totalSpent":192,"lastDate":"2026-10-14","firstDate":"2026-10-14","salespersons":[],"history":[{"date":"2026-10-14","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_231","name":"KELMIN ANAK PAGAN","phone":"60198777031","totalQty":10,"totalSpent":55,"lastDate":"2026-10-14","firstDate":"2026-10-14","salespersons":[],"history":[{"date":"2026-10-14","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_232","name":"SAMAT ANAK TIJONG","phone":"60136084336","totalQty":5,"totalSpent":27.5,"lastDate":"2026-10-14","firstDate":"2026-10-14","salespersons":[],"history":[{"date":"2026-10-14","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_233","name":"LAI OI KEN","phone":"601131671739","totalQty":3,"totalSpent":110,"lastDate":"2026-10-13","firstDate":"2026-06-21","salespersons":[],"history":[{"date":"2026-10-13","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-06-21","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_234","name":"PHANG SIAK HIONG","phone":"60138409474","totalQty":6,"totalSpent":33,"lastDate":"2026-10-13","firstDate":"2026-10-13","salespersons":[],"history":[{"date":"2026-10-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_235","name":"Sia Tay Kuek","phone":"60168521169","totalQty":5,"totalSpent":867,"lastDate":"2026-10-12","firstDate":"2026-07-14","salespersons":[],"history":[{"date":"2026-10-12","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-10-12","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-09-20","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-08-11","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-07-14","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_236","name":"TIMAH ANAK MEDANG","phone":"60178845733","totalQty":6,"totalSpent":33,"lastDate":"2026-10-12","firstDate":"2026-10-12","salespersons":[],"history":[{"date":"2026-10-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_237","name":"CHIN SZE CHUNG","phone":"601110532700","totalQty":6,"totalSpent":33,"lastDate":"2026-10-12","firstDate":"2026-10-12","salespersons":[],"history":[{"date":"2026-10-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_238","name":"TAN PICK SHAN","phone":"60138235560","totalQty":4,"totalSpent":22,"lastDate":"2026-10-12","firstDate":"2026-10-12","salespersons":[],"history":[{"date":"2026-10-12","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_239","name":"LEE MAY SI","phone":"60168973051","totalQty":10,"totalSpent":55,"lastDate":"2026-10-11","firstDate":"2026-07-29","salespersons":[],"history":[{"date":"2026-10-11","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-29","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_240","name":"ELIEZZ EIEZZA ANAK JUKI","phone":"60136786584","totalQty":4,"totalSpent":22,"lastDate":"2026-10-11","firstDate":"2026-10-11","salespersons":[],"history":[{"date":"2026-10-11","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_241","name":"MOHAMAD KHAZMIZIE BIN ABDULLAH","phone":"601172267545","totalQty":8,"totalSpent":44,"lastDate":"2026-10-10","firstDate":"2026-10-10","salespersons":[],"history":[{"date":"2026-10-10","qty":8,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_242","name":"LEE SOOK FONG","phone":"601110557228","totalQty":6,"totalSpent":33,"lastDate":"2026-10-10","firstDate":"2026-10-10","salespersons":[],"history":[{"date":"2026-10-10","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_243","name":"KONG FEI FEI","phone":"60198392292","totalQty":6,"totalSpent":33,"lastDate":"2026-10-10","firstDate":"2026-10-10","salespersons":[],"history":[{"date":"2026-10-10","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_244","name":"FRANCIS ANAK PANGAR","phone":"60135775246","totalQty":6,"totalSpent":33,"lastDate":"2026-09-29","firstDate":"2026-09-29","salespersons":[],"history":[{"date":"2026-09-29","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_245","name":"CHAI YU LI","phone":"601110537998","totalQty":4,"totalSpent":22,"lastDate":"2026-09-29","firstDate":"2026-09-29","salespersons":[],"history":[{"date":"2026-09-29","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_246","name":"GOH JIAN PING","phone":"60108888190","totalQty":1,"totalSpent":99,"lastDate":"2026-09-28","firstDate":"2026-09-28","salespersons":[],"history":[{"date":"2026-09-28","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_247","name":"LIU SHAN CHAI","phone":"60128486899","totalQty":10,"totalSpent":55,"lastDate":"2026-09-28","firstDate":"2026-09-28","salespersons":[],"history":[{"date":"2026-09-28","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_248","name":"LIEW YIK HUNG","phone":"60169807267","totalQty":6,"totalSpent":33,"lastDate":"2026-09-28","firstDate":"2026-09-28","salespersons":[],"history":[{"date":"2026-09-28","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_249","name":"LEONG KAM MING","phone":"60168937141","totalQty":5,"totalSpent":27.5,"lastDate":"2026-09-28","firstDate":"2026-09-28","salespersons":[],"history":[{"date":"2026-09-28","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_250","name":"NORIZAN BINTI ABANG ABDILLAH","phone":"60172123846","totalQty":4,"totalSpent":22,"lastDate":"2026-09-28","firstDate":"2026-09-28","salespersons":[],"history":[{"date":"2026-09-28","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_251","name":"NORINTAN BINTI ASAN","phone":"60173112001","totalQty":3,"totalSpent":16.5,"lastDate":"2026-09-28","firstDate":"2026-09-28","salespersons":[],"history":[{"date":"2026-09-28","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_252","name":"HALIMAH BINTI YUNUS","phone":"60138255029","totalQty":6,"totalSpent":126.5,"lastDate":"2026-09-27","firstDate":"2026-09-25","salespersons":[],"history":[{"date":"2026-09-27","qty":5,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-09-25","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_253","name":"HII LIK ONG","phone":"60109782086","totalQty":6,"totalSpent":33,"lastDate":"2026-09-27","firstDate":"2026-09-27","salespersons":[],"history":[{"date":"2026-09-27","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_254","name":"WANG JUN FATT","phone":"60139235288","totalQty":5,"totalSpent":27.5,"lastDate":"2026-09-26","firstDate":"2026-09-26","salespersons":[],"history":[{"date":"2026-09-26","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_255","name":"WONG SIE KUNG","phone":"60128885432","totalQty":1,"totalSpent":99,"lastDate":"2026-09-25","firstDate":"2026-09-25","salespersons":[],"history":[{"date":"2026-09-25","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_256","name":"THAM HOCK KHIANG","phone":"60138188877","totalQty":10,"totalSpent":55,"lastDate":"2026-09-25","firstDate":"2026-09-25","salespersons":[],"history":[{"date":"2026-09-25","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_257","name":"CHIN SIET JIN","phone":"60168993881","totalQty":10,"totalSpent":55,"lastDate":"2026-09-25","firstDate":"2026-09-25","salespersons":[],"history":[{"date":"2026-09-25","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_258","name":"AARON MARVIN ANAK VINCENT","phone":"60138288682","totalQty":3,"totalSpent":16.5,"lastDate":"2026-09-25","firstDate":"2026-09-25","salespersons":[],"history":[{"date":"2026-09-25","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_259","name":"POLOLINE ANAK BRUN","phone":"60137631233","totalQty":2,"totalSpent":11,"lastDate":"2026-09-25","firstDate":"2026-09-25","salespersons":[],"history":[{"date":"2026-09-25","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_260","name":"SIM POI SIANG","phone":"60168798749","totalQty":1,"totalSpent":99,"lastDate":"2026-09-24","firstDate":"2026-09-24","salespersons":[],"history":[{"date":"2026-09-24","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_261","name":"AMIN ANAK KUNNY","phone":"60135605832","totalQty":7,"totalSpent":38.5,"lastDate":"2026-09-24","firstDate":"2026-09-24","salespersons":[],"history":[{"date":"2026-09-24","qty":7,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_262","name":"HASIM ANAK TOM","phone":"601114047096","totalQty":4,"totalSpent":22,"lastDate":"2026-09-24","firstDate":"2026-09-24","salespersons":[],"history":[{"date":"2026-09-24","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_263","name":"LU CHAI LING","phone":"60146894739","totalQty":3,"totalSpent":16.5,"lastDate":"2026-09-24","firstDate":"2026-09-24","salespersons":[],"history":[{"date":"2026-09-24","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_264","name":"HAZMAN THEN BIN ABDULLAH","phone":"60117252893","totalQty":1,"totalSpent":99,"lastDate":"2026-09-23","firstDate":"2026-09-23","salespersons":[],"history":[{"date":"2026-09-23","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_265","name":"REBECCA ANAK BUJANG","phone":"60143999506","totalQty":10,"totalSpent":55,"lastDate":"2026-09-22","firstDate":"2026-08-16","salespersons":[],"history":[{"date":"2026-09-22","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-16","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_266","name":"CHIONG SIAW KIT","phone":"60109601772","totalQty":3,"totalSpent":16.5,"lastDate":"2026-09-22","firstDate":"2026-09-22","salespersons":[],"history":[{"date":"2026-09-22","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_267","name":"SUFIZAL BIN ISMAIL","phone":"60128755660","totalQty":4,"totalSpent":22,"lastDate":"2026-09-21","firstDate":"2026-06-25","salespersons":[],"history":[{"date":"2026-09-21","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-06-25","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_268","name":"BRUNO JONG KIM LUING","phone":"60138307258","totalQty":6,"totalSpent":33,"lastDate":"2026-09-20","firstDate":"2026-09-20","salespersons":[],"history":[{"date":"2026-09-20","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_269","name":"Hasanah Binti Rasam","phone":"60145836913","totalQty":6,"totalSpent":33,"lastDate":"2026-09-20","firstDate":"2026-09-20","salespersons":[],"history":[{"date":"2026-09-20","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_270","name":"CHAI PEI CHI","phone":"60172616998","totalQty":4,"totalSpent":22,"lastDate":"2026-09-20","firstDate":"2026-09-20","salespersons":[],"history":[{"date":"2026-09-20","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_271","name":"BONG AH SHIN","phone":"60168971081","totalQty":4,"totalSpent":22,"lastDate":"2026-09-20","firstDate":"2026-09-20","salespersons":[],"history":[{"date":"2026-09-20","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_272","name":"ROJER ANAK GARUKA","phone":"60137099160","totalQty":3,"totalSpent":16.5,"lastDate":"2026-09-20","firstDate":"2026-09-20","salespersons":[],"history":[{"date":"2026-09-20","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_273","name":"JEFFERSON TOMMY ANAK LAWRENCE","phone":"60145861392","totalQty":2,"totalSpent":11,"lastDate":"2026-09-20","firstDate":"2026-09-20","salespersons":[],"history":[{"date":"2026-09-20","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_274","name":"PANG KHONG SHIEN","phone":"60198895191","totalQty":1,"totalSpent":99,"lastDate":"2026-09-19","firstDate":"2026-09-19","salespersons":[],"history":[{"date":"2026-09-19","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_275","name":"JASON ANAK JEOFERY","phone":"601110581904","totalQty":6,"totalSpent":33,"lastDate":"2026-09-19","firstDate":"2026-09-19","salespersons":[],"history":[{"date":"2026-09-19","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_276","name":"SYLVESTER TUAH ANAK SANDAH","phone":"60138286099","totalQty":4,"totalSpent":22,"lastDate":"2026-09-19","firstDate":"2026-09-19","salespersons":[],"history":[{"date":"2026-09-19","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_277","name":"TAN LI NA","phone":"60168282835","totalQty":2,"totalSpent":11,"lastDate":"2026-09-19","firstDate":"2026-09-19","salespersons":[],"history":[{"date":"2026-09-19","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_278","name":"LIEW CHIA HUI","phone":"60197748155","totalQty":6,"totalSpent":33,"lastDate":"2026-09-18","firstDate":"2026-09-18","salespersons":[],"history":[{"date":"2026-09-18","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_279","name":"CHEN SIEW KIEN","phone":"60146841224","totalQty":2,"totalSpent":11,"lastDate":"2026-09-18","firstDate":"2026-09-18","salespersons":[],"history":[{"date":"2026-09-18","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_280","name":"FAISAL","phone":"601140011299","totalQty":10,"totalSpent":55,"lastDate":"2026-09-17","firstDate":"2026-09-17","salespersons":[],"history":[{"date":"2026-09-17","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_281","name":"EDISION ANAK TERANCE","phone":"60198393816","totalQty":1,"totalSpent":5.5,"lastDate":"2026-09-16","firstDate":"2026-09-16","salespersons":[],"history":[{"date":"2026-09-16","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_282","name":"KHO SWEE LIP","phone":"60124113088","totalQty":1,"totalSpent":192,"lastDate":"2026-09-15","firstDate":"2026-09-15","salespersons":[],"history":[{"date":"2026-09-15","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_283","name":"NOWET PHANG","phone":"60178865043","totalQty":6,"totalSpent":33,"lastDate":"2026-09-13","firstDate":"2026-09-13","salespersons":[],"history":[{"date":"2026-09-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_284","name":"JELINA ANAK JOHNNY","phone":"60128953123","totalQty":6,"totalSpent":33,"lastDate":"2026-09-13","firstDate":"2026-09-13","salespersons":[],"history":[{"date":"2026-09-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_285","name":"MARILYN ANAK FRANCIS UBU","phone":"60198558740","totalQty":4,"totalSpent":22,"lastDate":"2026-09-13","firstDate":"2026-09-13","salespersons":[],"history":[{"date":"2026-09-13","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_286","name":"CHONG TEK CHIN","phone":"60168977360","totalQty":3,"totalSpent":16.5,"lastDate":"2026-09-13","firstDate":"2026-09-13","salespersons":[],"history":[{"date":"2026-09-13","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_287","name":"VOON SUI LIAN","phone":"60196595363","totalQty":1,"totalSpent":99,"lastDate":"2026-09-12","firstDate":"2026-09-12","salespersons":[],"history":[{"date":"2026-09-12","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_288","name":"SALMAN","phone":"601115899689","totalQty":6,"totalSpent":33,"lastDate":"2026-09-12","firstDate":"2026-09-12","salespersons":[],"history":[{"date":"2026-09-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_289","name":"MELISSA","phone":"60102633478","totalQty":6,"totalSpent":33,"lastDate":"2026-09-12","firstDate":"2026-09-12","salespersons":[],"history":[{"date":"2026-09-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_290","name":"DAYANG NUR SYAFEEKA SALLEH","phone":"601151209797","totalQty":4,"totalSpent":22,"lastDate":"2026-09-12","firstDate":"2026-09-12","salespersons":[],"history":[{"date":"2026-09-12","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_291","name":"SIMON THEN KWANG WEE","phone":"60165753714","totalQty":8,"totalSpent":44,"lastDate":"2026-09-11","firstDate":"2026-09-11","salespersons":[],"history":[{"date":"2026-09-11","qty":8,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_292","name":"MARRY ANAK NYUIN","phone":"60198392621","totalQty":6,"totalSpent":33,"lastDate":"2026-09-11","firstDate":"2026-09-11","salespersons":[],"history":[{"date":"2026-09-11","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_293","name":"PET WEI KIEN","phone":"60138656155","totalQty":4,"totalSpent":22,"lastDate":"2026-09-11","firstDate":"2026-09-11","salespersons":[],"history":[{"date":"2026-09-11","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_294","name":"MOHD. NORZAIMAN BIN DAUD","phone":"60198605672","totalQty":3,"totalSpent":16.5,"lastDate":"2026-09-11","firstDate":"2026-09-11","salespersons":[],"history":[{"date":"2026-09-11","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_295","name":"Thien Kuet Moi","phone":"60128571643","totalQty":1,"totalSpent":192,"lastDate":"2026-09-10","firstDate":"2026-09-10","salespersons":[],"history":[{"date":"2026-09-10","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_296","name":"THIAN SIEW SIEW","phone":"60109648631","totalQty":10,"totalSpent":55,"lastDate":"2026-09-10","firstDate":"2026-09-10","salespersons":[],"history":[{"date":"2026-09-10","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_297","name":"TAN TZE SENG","phone":"60168081688","totalQty":10,"totalSpent":55,"lastDate":"2026-09-10","firstDate":"2026-09-10","salespersons":[],"history":[{"date":"2026-09-10","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_298","name":"ARON YU TECK CHIEN","phone":"60168936998","totalQty":8,"totalSpent":44,"lastDate":"2026-09-10","firstDate":"2026-07-10","salespersons":[],"history":[{"date":"2026-09-10","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-11","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-10","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_299","name":"SERVIA ANAK LAHOK","phone":"60168073646","totalQty":6,"totalSpent":33,"lastDate":"2026-09-10","firstDate":"2026-09-10","salespersons":[],"history":[{"date":"2026-09-10","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_300","name":"CHONG CHIEW YAN","phone":"60178992966","totalQty":6,"totalSpent":33,"lastDate":"2026-08-31","firstDate":"2026-08-31","salespersons":[],"history":[{"date":"2026-08-31","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_301","name":"CHONG VOON KHIONG","phone":"60109583227","totalQty":12,"totalSpent":66,"lastDate":"2026-08-30","firstDate":"2026-08-23","salespersons":[],"history":[{"date":"2026-08-30","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-23","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_302","name":"LING HAN ENG","phone":"60178085948","totalQty":10,"totalSpent":55,"lastDate":"2026-08-30","firstDate":"2026-08-30","salespersons":[],"history":[{"date":"2026-08-30","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_303","name":"LEONG CHIEW PING","phone":"60198362288","totalQty":1,"totalSpent":99,"lastDate":"2026-08-29","firstDate":"2026-08-29","salespersons":[],"history":[{"date":"2026-08-29","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_304","name":"CHAN KAM HOU","phone":"60198887676","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-29","firstDate":"2026-08-29","salespersons":[],"history":[{"date":"2026-08-29","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_305","name":"UMANG ANAK LIMEN","phone":"60104278446","totalQty":2,"totalSpent":11,"lastDate":"2026-08-29","firstDate":"2026-08-29","salespersons":[],"history":[{"date":"2026-08-29","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_306","name":"LAI FUI LING","phone":"60102398876","totalQty":6,"totalSpent":33,"lastDate":"2026-08-28","firstDate":"2026-08-28","salespersons":[],"history":[{"date":"2026-08-28","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_307","name":"SIMPIA ANAK BAKAT","phone":"601117507152","totalQty":6,"totalSpent":33,"lastDate":"2026-08-28","firstDate":"2026-08-28","salespersons":[],"history":[{"date":"2026-08-28","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_308","name":"BONG CHOK CHIAN","phone":"60142366268","totalQty":4,"totalSpent":22,"lastDate":"2026-08-28","firstDate":"2026-08-28","salespersons":[],"history":[{"date":"2026-08-28","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_309","name":"CHANG SUK QIN","phone":"60168617735","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-28","firstDate":"2026-08-28","salespersons":[],"history":[{"date":"2026-08-28","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_310","name":"JONG TZE CHEE","phone":"60143376945","totalQty":1,"totalSpent":99,"lastDate":"2026-08-27","firstDate":"2026-08-27","salespersons":[],"history":[{"date":"2026-08-27","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_311","name":"BITI JONG","phone":"60128793126","totalQty":2,"totalSpent":11,"lastDate":"2026-08-27","firstDate":"2026-08-27","salespersons":[],"history":[{"date":"2026-08-27","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_312","name":"LEE FUI CHIEW","phone":"60138751182","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-27","firstDate":"2026-08-27","salespersons":[],"history":[{"date":"2026-08-27","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_313","name":"COLLIN GOH TEE KHIANG","phone":"60198188113","totalQty":1,"totalSpent":99,"lastDate":"2026-08-25","firstDate":"2026-08-25","salespersons":[],"history":[{"date":"2026-08-25","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_314","name":"THEN POH KIANG","phone":"601111219758","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-25","firstDate":"2026-08-25","salespersons":[],"history":[{"date":"2026-08-25","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_315","name":"MUHAMMAD ABDUL ROZAQ","phone":"601125313881","totalQty":6,"totalSpent":33,"lastDate":"2026-08-24","firstDate":"2026-08-24","salespersons":[],"history":[{"date":"2026-08-24","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_316","name":"KHEW LAU FAH","phone":"601111401296","totalQty":10,"totalSpent":55,"lastDate":"2026-08-23","firstDate":"2026-08-23","salespersons":[],"history":[{"date":"2026-08-23","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_317","name":"KHO LEE HUA","phone":"60135723399","totalQty":4,"totalSpent":22,"lastDate":"2026-08-23","firstDate":"2026-08-23","salespersons":[],"history":[{"date":"2026-08-23","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_318","name":"LENTER ANAK NYOBET","phone":"60128862887","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-23","firstDate":"2026-08-23","salespersons":[],"history":[{"date":"2026-08-23","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_319","name":"LAI LEE KHIUN","phone":"60168628709","totalQty":1,"totalSpent":192,"lastDate":"2026-08-22","firstDate":"2026-08-22","salespersons":[],"history":[{"date":"2026-08-22","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_320","name":"CHOO YEP LING","phone":"601125292816","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-22","firstDate":"2026-08-22","salespersons":[],"history":[{"date":"2026-08-22","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_321","name":"NURUL ALIZA BINTI ABDULLAH","phone":"60178565144","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-22","firstDate":"2026-08-22","salespersons":[],"history":[{"date":"2026-08-22","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_322","name":"WONG SIAW ING","phone":"60198552310","totalQty":1,"totalSpent":192,"lastDate":"2026-08-21","firstDate":"2026-08-21","salespersons":[],"history":[{"date":"2026-08-21","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_323","name":"DAVID LIAW KHIM HIAN","phone":"60168898278","totalQty":8,"totalSpent":44,"lastDate":"2026-08-21","firstDate":"2026-08-21","salespersons":[],"history":[{"date":"2026-08-21","qty":8,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_324","name":"SIREP ANAK NGESEG","phone":"60138007791","totalQty":6,"totalSpent":33,"lastDate":"2026-08-21","firstDate":"2026-08-21","salespersons":[],"history":[{"date":"2026-08-21","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_325","name":"RODING ANAK ROBIN ELES","phone":"601125042189","totalQty":6,"totalSpent":33,"lastDate":"2026-08-21","firstDate":"2026-08-21","salespersons":[],"history":[{"date":"2026-08-21","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_326","name":"TAN LAI HOCK","phone":"60148819191","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-21","firstDate":"2026-08-21","salespersons":[],"history":[{"date":"2026-08-21","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_327","name":"MOHAMMAD SHAHRIZAL BIN ABDULLAH","phone":"60178368902","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-21","firstDate":"2026-08-21","salespersons":[],"history":[{"date":"2026-08-21","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_328","name":"KIEW LEE SIA","phone":"60168927577","totalQty":6,"totalSpent":33,"lastDate":"2026-08-20","firstDate":"2026-08-20","salespersons":[],"history":[{"date":"2026-08-20","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_329","name":"WONG CHING ING","phone":"60168748993","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-20","firstDate":"2026-08-18","salespersons":[],"history":[{"date":"2026-08-20","qty":3,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-18","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_330","name":"DORA ANAK KALAS","phone":"60168080627","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-20","firstDate":"2026-08-20","salespersons":[],"history":[{"date":"2026-08-20","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_331","name":"SIM BENG TECK","phone":"60138395090","totalQty":1,"totalSpent":99,"lastDate":"2026-08-19","firstDate":"2026-08-19","salespersons":[],"history":[{"date":"2026-08-19","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_332","name":"SEE HUAH LIANG","phone":"60128792103","totalQty":10,"totalSpent":55,"lastDate":"2026-08-19","firstDate":"2026-08-19","salespersons":[],"history":[{"date":"2026-08-19","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_333","name":"NG CHONG HOON","phone":"60128836696","totalQty":10,"totalSpent":55,"lastDate":"2026-08-19","firstDate":"2026-08-19","salespersons":[],"history":[{"date":"2026-08-19","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_334","name":"TAY KHIN VAN","phone":"60128988258","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-19","firstDate":"2026-08-19","salespersons":[],"history":[{"date":"2026-08-19","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_335","name":"LAI CHAI KIAN","phone":"60194538389","totalQty":2,"totalSpent":11,"lastDate":"2026-08-19","firstDate":"2026-08-19","salespersons":[],"history":[{"date":"2026-08-19","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_336","name":"WONG YEW KWANG","phone":"60178371711","totalQty":3,"totalSpent":16.5,"lastDate":"2026-08-18","firstDate":"2026-08-18","salespersons":[],"history":[{"date":"2026-08-18","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_337","name":"LAI SIEW KHIUN","phone":"60137623889","totalQty":6,"totalSpent":33,"lastDate":"2026-08-17","firstDate":"2026-08-17","salespersons":[],"history":[{"date":"2026-08-17","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_338","name":"TERA ANAK NYELIPAN","phone":"60128930109","totalQty":4,"totalSpent":22,"lastDate":"2026-08-17","firstDate":"2026-08-17","salespersons":[],"history":[{"date":"2026-08-17","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_339","name":"CHANG BOON CHOI","phone":"60168958638","totalQty":5,"totalSpent":121,"lastDate":"2026-08-16","firstDate":"2026-08-12","salespersons":[],"history":[{"date":"2026-08-16","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-08-12","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_340","name":"CHANG SZE CHIENG","phone":"60168755323","totalQty":13,"totalSpent":71.5,"lastDate":"2026-08-16","firstDate":"2026-07-15","salespersons":[],"history":[{"date":"2026-08-16","qty":1,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-08-15","qty":5,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-22","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-15","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_341","name":"BONG SIEW CHIN","phone":"60168906293","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-16","firstDate":"2026-08-16","salespersons":[],"history":[{"date":"2026-08-16","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_342","name":"GRACE HIU SIUK JING","phone":"60137222229","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-16","firstDate":"2026-08-16","salespersons":[],"history":[{"date":"2026-08-16","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_343","name":"TING MENG","phone":"60128862726","totalQty":1,"totalSpent":99,"lastDate":"2026-08-15","firstDate":"2026-08-15","salespersons":[],"history":[{"date":"2026-08-15","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_344","name":"LIEW TOH KANG","phone":"60178551889","totalQty":9,"totalSpent":49.5,"lastDate":"2026-08-15","firstDate":"2026-08-15","salespersons":[],"history":[{"date":"2026-08-15","qty":9,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_345","name":"ZAITON BINTI BRAHIM","phone":"601173754383","totalQty":6,"totalSpent":33,"lastDate":"2026-08-15","firstDate":"2026-08-15","salespersons":[],"history":[{"date":"2026-08-15","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_346","name":"ELMERDA ESHER ANAK KATEEN","phone":"60175254844","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-15","firstDate":"2026-08-15","salespersons":[],"history":[{"date":"2026-08-15","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_347","name":"RAMIE ANAK PRANCHIS","phone":"601119893355","totalQty":4,"totalSpent":22,"lastDate":"2026-08-15","firstDate":"2026-08-15","salespersons":[],"history":[{"date":"2026-08-15","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_348","name":"THAM SHI JIE","phone":"601126160320","totalQty":1,"totalSpent":192,"lastDate":"2026-08-14","firstDate":"2026-08-14","salespersons":[],"history":[{"date":"2026-08-14","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_349","name":"NEIWIN ANAK SPINNEA","phone":"60198762372","totalQty":10,"totalSpent":55,"lastDate":"2026-08-14","firstDate":"2026-08-14","salespersons":[],"history":[{"date":"2026-08-14","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_350","name":"JONG FUI LIN","phone":"60198576336","totalQty":6,"totalSpent":33,"lastDate":"2026-08-14","firstDate":"2026-08-14","salespersons":[],"history":[{"date":"2026-08-14","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_351","name":"LIEW JONG LONG","phone":"60168008547","totalQty":6,"totalSpent":33,"lastDate":"2026-08-14","firstDate":"2026-08-14","salespersons":[],"history":[{"date":"2026-08-14","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_352","name":"LEE SHAW KIEN","phone":"60128812678","totalQty":3,"totalSpent":16.5,"lastDate":"2026-08-14","firstDate":"2026-08-14","salespersons":[],"history":[{"date":"2026-08-14","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_353","name":"SANDRADY JOHN MICHAEL","phone":"601153305858","totalQty":2,"totalSpent":11,"lastDate":"2026-08-14","firstDate":"2026-08-14","salespersons":[],"history":[{"date":"2026-08-14","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_354","name":"LIEW SIAW CHIEN","phone":"60178052213","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-14","firstDate":"2026-08-14","salespersons":[],"history":[{"date":"2026-08-14","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_355","name":"LIEW JUNG CHIN","phone":"60168571212","totalQty":2,"totalSpent":384,"lastDate":"2026-08-13","firstDate":"2026-06-27","salespersons":[],"history":[{"date":"2026-08-13","qty":1,"price":192,"pack":"116075 - TWINP40"},{"date":"2026-06-27","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_356","name":"MOHAMAD ZAKRI BIN ZAIM","phone":"601117893408","totalQty":6,"totalSpent":33,"lastDate":"2026-08-13","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-08-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_357","name":"LEE YUN CHANG","phone":"601119888787","totalQty":6,"totalSpent":33,"lastDate":"2026-08-13","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-08-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_358","name":"LEONG SENG NGIP","phone":"60168617899","totalQty":6,"totalSpent":33,"lastDate":"2026-08-13","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-08-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_359","name":"SNG SIOK CHING","phone":"60128995816","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-13","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-08-13","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_360","name":"CHIN FONG LIAN","phone":"60169339181","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-13","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-08-13","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_361","name":"AHMAD BIN WET","phone":"60169759121","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-13","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-08-13","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_362","name":"ERIC CHONG YI XUAN","phone":"60183832000","totalQty":4,"totalSpent":22,"lastDate":"2026-08-13","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-08-13","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_363","name":"THIAN JOON KONG","phone":"60145919934","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-13","firstDate":"2026-08-13","salespersons":[],"history":[{"date":"2026-08-13","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_364","name":"ALAN KONG MIN LIANG","phone":"60168973117","totalQty":6,"totalSpent":126.5,"lastDate":"2026-08-12","firstDate":"2026-07-25","salespersons":[],"history":[{"date":"2026-08-12","qty":1,"price":99,"pack":"116075 - BOX20"},{"date":"2026-07-25","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_365","name":"LAI SZE CHUNG","phone":"60163087610","totalQty":6,"totalSpent":33,"lastDate":"2026-08-12","firstDate":"2026-08-12","salespersons":[],"history":[{"date":"2026-08-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_366","name":"SAPIAH BINTI MENTERANG","phone":"60128098094","totalQty":6,"totalSpent":33,"lastDate":"2026-08-12","firstDate":"2026-08-12","salespersons":[],"history":[{"date":"2026-08-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_367","name":"PETER THEN CHOO PHONG","phone":"601115341055","totalQty":6,"totalSpent":33,"lastDate":"2026-08-12","firstDate":"2026-08-12","salespersons":[],"history":[{"date":"2026-08-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_368","name":"JOSEPHINE SARI ANAK NYAWIN","phone":"60198384351","totalQty":5,"totalSpent":27.5,"lastDate":"2026-08-12","firstDate":"2026-08-12","salespersons":[],"history":[{"date":"2026-08-12","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_369","name":"KHAUR QUARDISH ANAK MAROP","phone":"60168664907","totalQty":4,"totalSpent":22,"lastDate":"2026-08-12","firstDate":"2026-08-12","salespersons":[],"history":[{"date":"2026-08-12","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_370","name":"LEONG MIN HUAT","phone":"60168083848","totalQty":3,"totalSpent":16.5,"lastDate":"2026-08-12","firstDate":"2026-08-12","salespersons":[],"history":[{"date":"2026-08-12","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_371","name":"JONG KIAM FU","phone":"60168092083","totalQty":3,"totalSpent":16.5,"lastDate":"2026-08-12","firstDate":"2026-08-12","salespersons":[],"history":[{"date":"2026-08-12","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_372","name":"YAP CHAU CHI","phone":"60128950025","totalQty":1,"totalSpent":99,"lastDate":"2026-08-11","firstDate":"2026-08-11","salespersons":[],"history":[{"date":"2026-08-11","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_373","name":"ENG QUEK HOON","phone":"60168776144","totalQty":1,"totalSpent":99,"lastDate":"2026-08-11","firstDate":"2026-08-11","salespersons":[],"history":[{"date":"2026-08-11","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_374","name":"HILARY MALILA ANAK ANDREW ANDING","phone":"60198772130","totalQty":8,"totalSpent":44,"lastDate":"2026-08-11","firstDate":"2026-08-11","salespersons":[],"history":[{"date":"2026-08-11","qty":8,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_375","name":"LIM ZHUN PIN","phone":"601131516100","totalQty":6,"totalSpent":33,"lastDate":"2026-08-11","firstDate":"2026-08-11","salespersons":[],"history":[{"date":"2026-08-11","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_376","name":"LEONG FOOK SHIN","phone":"60192638276","totalQty":1,"totalSpent":99,"lastDate":"2026-08-10","firstDate":"2026-08-10","salespersons":[],"history":[{"date":"2026-08-10","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_377","name":"CHUNG SAY KIONG","phone":"60109797668","totalQty":6,"totalSpent":33,"lastDate":"2026-08-10","firstDate":"2026-08-10","salespersons":[],"history":[{"date":"2026-08-10","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_378","name":"CHONG YU FONG","phone":"60198891207","totalQty":6,"totalSpent":33,"lastDate":"2026-08-10","firstDate":"2026-08-10","salespersons":[],"history":[{"date":"2026-08-10","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_379","name":"CHONG LIAN KON","phone":"60182408868","totalQty":4,"totalSpent":22,"lastDate":"2026-08-10","firstDate":"2026-08-10","salespersons":[],"history":[{"date":"2026-08-10","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_380","name":"CHIN SIEW BEI","phone":"60168089214","totalQty":4,"totalSpent":22,"lastDate":"2026-08-10","firstDate":"2026-08-10","salespersons":[],"history":[{"date":"2026-08-10","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_381","name":"WONG SIEW YEN","phone":"60138490135","totalQty":4,"totalSpent":22,"lastDate":"2026-08-10","firstDate":"2026-08-10","salespersons":[],"history":[{"date":"2026-08-10","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_382","name":"VIVIAN TEO WEI WEI","phone":"60168970348","totalQty":2,"totalSpent":11,"lastDate":"2026-08-10","firstDate":"2026-08-10","salespersons":[],"history":[{"date":"2026-08-10","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_383","name":"ONG MING CHUN","phone":"60177299001","totalQty":1,"totalSpent":5.5,"lastDate":"2026-08-10","firstDate":"2026-08-10","salespersons":[],"history":[{"date":"2026-08-10","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_384","name":"MAIMUNAH BINTI MAHSEN","phone":"60135638017","totalQty":10,"totalSpent":55,"lastDate":"2026-07-31","firstDate":"2026-07-31","salespersons":[],"history":[{"date":"2026-07-31","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_385","name":"JONG KOK FAH","phone":"60178233118","totalQty":4,"totalSpent":22,"lastDate":"2026-07-31","firstDate":"2026-07-31","salespersons":[],"history":[{"date":"2026-07-31","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_386","name":"SENDI ANAK EYUS","phone":"60193559564","totalQty":4,"totalSpent":22,"lastDate":"2026-07-31","firstDate":"2026-07-31","salespersons":[],"history":[{"date":"2026-07-31","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_387","name":"SITI MASTIKA RAHAYU BT SELI","phone":"601133727344","totalQty":4,"totalSpent":22,"lastDate":"2026-07-31","firstDate":"2026-07-31","salespersons":[],"history":[{"date":"2026-07-31","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_388","name":"JONG LEE LEE","phone":"60198756112","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-31","firstDate":"2026-07-31","salespersons":[],"history":[{"date":"2026-07-31","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_389","name":"HERYSON ANAK SUMPING","phone":"60143700908","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-31","firstDate":"2026-07-31","salespersons":[],"history":[{"date":"2026-07-31","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_390","name":"MUJAP","phone":"60145082269","totalQty":10,"totalSpent":55,"lastDate":"2026-07-30","firstDate":"2026-07-30","salespersons":[],"history":[{"date":"2026-07-30","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_391","name":"BOON WAN CHING","phone":"60162861829","totalQty":6,"totalSpent":33,"lastDate":"2026-07-30","firstDate":"2026-07-30","salespersons":[],"history":[{"date":"2026-07-30","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_392","name":"HANAH BINTI JUMAT","phone":"60138324774","totalQty":6,"totalSpent":33,"lastDate":"2026-07-30","firstDate":"2026-07-30","salespersons":[],"history":[{"date":"2026-07-30","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_393","name":"CHANG KOH SIOUNG","phone":"60128188771","totalQty":4,"totalSpent":22,"lastDate":"2026-07-30","firstDate":"2026-07-30","salespersons":[],"history":[{"date":"2026-07-30","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_394","name":"LEE CHEE KIONG","phone":"60168538084","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-30","firstDate":"2026-07-30","salespersons":[],"history":[{"date":"2026-07-30","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_395","name":"ELIZABETH NARA EGAT","phone":"60138107884","totalQty":4,"totalSpent":22,"lastDate":"2026-07-29","firstDate":"2026-07-29","salespersons":[],"history":[{"date":"2026-07-29","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_396","name":"LOW YAW NAM","phone":"60166062989","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-29","firstDate":"2026-07-29","salespersons":[],"history":[{"date":"2026-07-29","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_397","name":"RUSSELL CHUA SZE HIEN","phone":"60142825852","totalQty":1,"totalSpent":99,"lastDate":"2026-07-28","firstDate":"2026-07-28","salespersons":[],"history":[{"date":"2026-07-28","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_398","name":"LIM SIONG SHIEN","phone":"60168500837","totalQty":10,"totalSpent":55,"lastDate":"2026-07-28","firstDate":"2026-07-28","salespersons":[],"history":[{"date":"2026-07-28","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_399","name":"SABINA BINTI OTHMAN","phone":"60178092668","totalQty":4,"totalSpent":22,"lastDate":"2026-07-28","firstDate":"2026-07-28","salespersons":[],"history":[{"date":"2026-07-28","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_400","name":"PHANG CHIEW FUNG","phone":"60168821054","totalQty":4,"totalSpent":22,"lastDate":"2026-07-28","firstDate":"2026-07-28","salespersons":[],"history":[{"date":"2026-07-28","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_401","name":"REGINA JONG SZE TENG","phone":"60143134218","totalQty":6,"totalSpent":33,"lastDate":"2026-07-27","firstDate":"2026-07-27","salespersons":[],"history":[{"date":"2026-07-27","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_402","name":"ALEXSON ANDY ANAK ABANG","phone":"60139910642","totalQty":6,"totalSpent":33,"lastDate":"2026-07-27","firstDate":"2026-07-27","salespersons":[],"history":[{"date":"2026-07-27","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_403","name":"THIEN FATT KIONG","phone":"60189757262","totalQty":6,"totalSpent":33,"lastDate":"2026-07-27","firstDate":"2026-07-27","salespersons":[],"history":[{"date":"2026-07-27","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_404","name":"DAVID TAN CHEN KHON","phone":"60168900110","totalQty":6,"totalSpent":33,"lastDate":"2026-07-27","firstDate":"2026-07-27","salespersons":[],"history":[{"date":"2026-07-27","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_405","name":"PHILIP BERNABAS","phone":"60168927593","totalQty":6,"totalSpent":33,"lastDate":"2026-07-27","firstDate":"2026-07-27","salespersons":[],"history":[{"date":"2026-07-27","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_406","name":"BOON FOON FAR","phone":"60168936885","totalQty":6,"totalSpent":33,"lastDate":"2026-07-27","firstDate":"2026-07-27","salespersons":[],"history":[{"date":"2026-07-27","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_407","name":"KERINA ANAK NAPIN","phone":"601136959112","totalQty":6,"totalSpent":33,"lastDate":"2026-07-25","firstDate":"2026-07-25","salespersons":[],"history":[{"date":"2026-07-25","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_408","name":"NUOT ANAK NYABUT","phone":"60178573517","totalQty":6,"totalSpent":33,"lastDate":"2026-07-25","firstDate":"2026-07-25","salespersons":[],"history":[{"date":"2026-07-25","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_409","name":"FELLICIA ANAK NGADAM","phone":"601120902418","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-25","firstDate":"2026-07-25","salespersons":[],"history":[{"date":"2026-07-25","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_410","name":"TEN LEK","phone":"60168766704","totalQty":10,"totalSpent":55,"lastDate":"2026-07-24","firstDate":"2026-07-19","salespersons":[],"history":[{"date":"2026-07-24","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-07-19","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_411","name":"SHIM KHI CHUNG","phone":"60128096233","totalQty":5,"totalSpent":27.5,"lastDate":"2026-07-24","firstDate":"2026-07-24","salespersons":[],"history":[{"date":"2026-07-24","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_412","name":"FAZIRA BINTI MOHD NAZERI TAN","phone":"60128717911","totalQty":1,"totalSpent":5.5,"lastDate":"2026-07-24","firstDate":"2026-07-24","salespersons":[],"history":[{"date":"2026-07-24","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_413","name":"CHOO SIAW JIN","phone":"60128863419","totalQty":1,"totalSpent":99,"lastDate":"2026-07-23","firstDate":"2026-07-23","salespersons":[],"history":[{"date":"2026-07-23","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_414","name":"ATAM ANAK GUNTOK","phone":"60143942422","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-23","firstDate":"2026-07-23","salespersons":[],"history":[{"date":"2026-07-23","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_415","name":"KHIU SIEW KIAN","phone":"60168935567","totalQty":4,"totalSpent":22,"lastDate":"2026-07-22","firstDate":"2026-07-22","salespersons":[],"history":[{"date":"2026-07-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_416","name":"HIEW FOO LIN","phone":"60198764543","totalQty":4,"totalSpent":22,"lastDate":"2026-07-22","firstDate":"2026-07-22","salespersons":[],"history":[{"date":"2026-07-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_417","name":"RICKY","phone":"60166315034","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-22","firstDate":"2026-07-22","salespersons":[],"history":[{"date":"2026-07-22","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_418","name":"LEONG CHENG MING","phone":"60128044330","totalQty":6,"totalSpent":33,"lastDate":"2026-07-21","firstDate":"2026-07-21","salespersons":[],"history":[{"date":"2026-07-21","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_419","name":"SITI NORFITRI BINTI MIT","phone":"60146411377","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-21","firstDate":"2026-07-21","salespersons":[],"history":[{"date":"2026-07-21","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_420","name":"LEONG KAY FONG","phone":"60166793002","totalQty":2,"totalSpent":11,"lastDate":"2026-07-21","firstDate":"2026-07-21","salespersons":[],"history":[{"date":"2026-07-21","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_421","name":"LEI FENG LIANG","phone":"60165222389","totalQty":5,"totalSpent":121,"lastDate":"2026-07-20","firstDate":"2026-06-24","salespersons":[],"history":[{"date":"2026-07-20","qty":4,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-06-24","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_422","name":"BONG CHEE CHONG","phone":"60198882280","totalQty":1,"totalSpent":99,"lastDate":"2026-07-20","firstDate":"2026-07-20","salespersons":[],"history":[{"date":"2026-07-20","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_423","name":"YII HIENG KUONG","phone":"60122984332","totalQty":6,"totalSpent":33,"lastDate":"2026-07-20","firstDate":"2026-07-20","salespersons":[],"history":[{"date":"2026-07-20","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_424","name":"JEE SIAW HUEI","phone":"60198558891","totalQty":6,"totalSpent":33,"lastDate":"2026-07-20","firstDate":"2026-07-20","salespersons":[],"history":[{"date":"2026-07-20","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_425","name":"JESLEN ANAK JOIN","phone":"601136506185","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-20","firstDate":"2026-07-20","salespersons":[],"history":[{"date":"2026-07-20","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_426","name":"FU KUET YUNG","phone":"60138301827","totalQty":6,"totalSpent":33,"lastDate":"2026-07-19","firstDate":"2026-07-19","salespersons":[],"history":[{"date":"2026-07-19","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_427","name":"LIEW THIAN KUI","phone":"60139529894","totalQty":5,"totalSpent":27.5,"lastDate":"2026-07-19","firstDate":"2026-07-19","salespersons":[],"history":[{"date":"2026-07-19","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_428","name":"DUNSTAN ANAK RUMPANG","phone":"601116098542","totalQty":6,"totalSpent":33,"lastDate":"2026-07-18","firstDate":"2026-07-18","salespersons":[],"history":[{"date":"2026-07-18","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_429","name":"FRENSYLLAH JAUNEY","phone":"60138772051","totalQty":4,"totalSpent":22,"lastDate":"2026-07-18","firstDate":"2026-07-18","salespersons":[],"history":[{"date":"2026-07-18","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_430","name":"GODFRIED ANAK SINGKA","phone":"601172492163","totalQty":6,"totalSpent":33,"lastDate":"2026-07-16","firstDate":"2026-07-16","salespersons":[],"history":[{"date":"2026-07-16","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_431","name":"JEPY ANAK KAMA","phone":"60128508239","totalQty":4,"totalSpent":22,"lastDate":"2026-07-16","firstDate":"2026-07-16","salespersons":[],"history":[{"date":"2026-07-16","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_432","name":"JUBAIDAH BINTI MOHAMED SABIL","phone":"60148980135","totalQty":4,"totalSpent":22,"lastDate":"2026-07-16","firstDate":"2026-07-16","salespersons":[],"history":[{"date":"2026-07-16","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_433","name":"TRACY CYNTHIA","phone":"60169950118","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-16","firstDate":"2026-07-16","salespersons":[],"history":[{"date":"2026-07-16","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_434","name":"YUNG AH POH","phone":"60168037586","totalQty":6,"totalSpent":33,"lastDate":"2026-07-15","firstDate":"2026-07-15","salespersons":[],"history":[{"date":"2026-07-15","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_435","name":"ROBERT EMPENIT ANAK SAMAT","phone":"60138179326","totalQty":4,"totalSpent":22,"lastDate":"2026-07-15","firstDate":"2026-07-15","salespersons":[],"history":[{"date":"2026-07-15","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_436","name":"LAI NUM CHIANG","phone":"60168914533","totalQty":5,"totalSpent":27.5,"lastDate":"2026-07-14","firstDate":"2026-07-14","salespersons":[],"history":[{"date":"2026-07-14","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_437","name":"VONG ALEK","phone":"60128803987","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-14","firstDate":"2026-07-14","salespersons":[],"history":[{"date":"2026-07-14","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_438","name":"JONG HEIN HUI","phone":"60173986687","totalQty":1,"totalSpent":192,"lastDate":"2026-07-13","firstDate":"2026-07-13","salespersons":[],"history":[{"date":"2026-07-13","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_439","name":"LILY LIM","phone":"60168900165","totalQty":6,"totalSpent":33,"lastDate":"2026-07-13","firstDate":"2026-07-13","salespersons":[],"history":[{"date":"2026-07-13","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_440","name":"CHANG NYUK CHIN","phone":"60109210598","totalQty":4,"totalSpent":22,"lastDate":"2026-07-13","firstDate":"2026-07-13","salespersons":[],"history":[{"date":"2026-07-13","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_441","name":"CHANEY ANAK SIKEN","phone":"601115909668","totalQty":2,"totalSpent":11,"lastDate":"2026-07-13","firstDate":"2026-07-13","salespersons":[],"history":[{"date":"2026-07-13","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_442","name":"WINNIE SIM SANG SANG","phone":"60138098533","totalQty":2,"totalSpent":11,"lastDate":"2026-07-13","firstDate":"2026-07-13","salespersons":[],"history":[{"date":"2026-07-13","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_443","name":"BONG OI JUN","phone":"60168706699","totalQty":1,"totalSpent":5.5,"lastDate":"2026-07-13","firstDate":"2026-07-13","salespersons":[],"history":[{"date":"2026-07-13","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_444","name":"NOORIZAH BT WAHAD","phone":"60189795110","totalQty":6,"totalSpent":33,"lastDate":"2026-07-12","firstDate":"2026-07-12","salespersons":[],"history":[{"date":"2026-07-12","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_445","name":"SITI NUR HANISAH","phone":"601111361370","totalQty":4,"totalSpent":22,"lastDate":"2026-07-12","firstDate":"2026-07-12","salespersons":[],"history":[{"date":"2026-07-12","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_446","name":"SITI SURYANI BINTI ABDULLAH","phone":"60128720953","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-12","firstDate":"2026-07-12","salespersons":[],"history":[{"date":"2026-07-12","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_447","name":"SIM NYONG CHIN","phone":"60172145181","totalQty":3,"totalSpent":16.5,"lastDate":"2026-07-12","firstDate":"2026-07-12","salespersons":[],"history":[{"date":"2026-07-12","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_448","name":"CHONG NYUK NGO","phone":"60168841047","totalQty":1,"totalSpent":99,"lastDate":"2026-07-11","firstDate":"2026-07-11","salespersons":[],"history":[{"date":"2026-07-11","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_449","name":"FOONG BOON CHOO","phone":"60128816281","totalQty":1,"totalSpent":99,"lastDate":"2026-07-10","firstDate":"2026-07-10","salespersons":[],"history":[{"date":"2026-07-10","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_450","name":"LAI SIEW LING","phone":"60123295352","totalQty":10,"totalSpent":55,"lastDate":"2026-07-10","firstDate":"2026-07-10","salespersons":[],"history":[{"date":"2026-07-10","qty":10,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_451","name":"SIAO LEY HIONG","phone":"60146967739","totalQty":6,"totalSpent":33,"lastDate":"2026-07-10","firstDate":"2026-07-10","salespersons":[],"history":[{"date":"2026-07-10","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_452","name":"TEO WAN CHING","phone":"60128988933","totalQty":6,"totalSpent":33,"lastDate":"2026-07-10","firstDate":"2026-07-10","salespersons":[],"history":[{"date":"2026-07-10","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_453","name":"BONG LEE FUN","phone":"60168923526","totalQty":5,"totalSpent":27.5,"lastDate":"2026-07-10","firstDate":"2026-07-10","salespersons":[],"history":[{"date":"2026-07-10","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_454","name":"LING BIN RU","phone":"60104028483","totalQty":4,"totalSpent":22,"lastDate":"2026-07-10","firstDate":"2026-07-10","salespersons":[],"history":[{"date":"2026-07-10","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_455","name":"Lucy Anak Andil","phone":"60198893215","totalQty":1,"totalSpent":192,"lastDate":"2026-06-30","firstDate":"2026-06-30","salespersons":[],"history":[{"date":"2026-06-30","qty":1,"price":192,"pack":"116075 - TWINP40"}]},{"id":"OX_CUST_456","name":"BRANDON ANAK HIM","phone":"601125292844","totalQty":2,"totalSpent":11,"lastDate":"2026-06-30","firstDate":"2026-06-30","salespersons":[],"history":[{"date":"2026-06-30","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_457","name":"SCOLARRY ANAK DENNY","phone":"60142070114","totalQty":12,"totalSpent":66,"lastDate":"2026-06-29","firstDate":"2026-06-24","salespersons":[],"history":[{"date":"2026-06-29","qty":6,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-06-24","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_458","name":"FLORIA ANAK KENNEDDY LAYANG","phone":"60168091306","totalQty":6,"totalSpent":33,"lastDate":"2026-06-28","firstDate":"2026-06-28","salespersons":[],"history":[{"date":"2026-06-28","qty":3,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-06-28","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_459","name":"TENG YIEW KWANG","phone":"60168317145","totalQty":4,"totalSpent":22,"lastDate":"2026-06-28","firstDate":"2026-06-28","salespersons":[],"history":[{"date":"2026-06-28","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_460","name":"WONG SIE KAH","phone":"60168646708","totalQty":4,"totalSpent":22,"lastDate":"2026-06-28","firstDate":"2026-06-28","salespersons":[],"history":[{"date":"2026-06-28","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_461","name":"TING HUA HUANG","phone":"60128839886","totalQty":3,"totalSpent":297,"lastDate":"2026-06-27","firstDate":"2026-06-27","salespersons":[],"history":[{"date":"2026-06-27","qty":3,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_462","name":"WONG KING HWANG","phone":"60198581933","totalQty":3,"totalSpent":297,"lastDate":"2026-06-27","firstDate":"2026-06-27","salespersons":[],"history":[{"date":"2026-06-27","qty":3,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_463","name":"HO JIA XIONG","phone":"60165755209","totalQty":5,"totalSpent":27.5,"lastDate":"2026-06-27","firstDate":"2026-06-27","salespersons":[],"history":[{"date":"2026-06-27","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_464","name":"KONG HUI LAN","phone":"60168996269","totalQty":4,"totalSpent":22,"lastDate":"2026-06-27","firstDate":"2026-06-27","salespersons":[],"history":[{"date":"2026-06-27","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_465","name":"LIEW HUI LING","phone":"60168602027","totalQty":4,"totalSpent":22,"lastDate":"2026-06-27","firstDate":"2026-06-27","salespersons":[],"history":[{"date":"2026-06-27","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_466","name":"ROGER ANAK ABOI","phone":"60148125873","totalQty":4,"totalSpent":22,"lastDate":"2026-06-26","firstDate":"2026-06-26","salespersons":[],"history":[{"date":"2026-06-26","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_467","name":"YEO HOCK HUAT","phone":"60168901023","totalQty":2,"totalSpent":11,"lastDate":"2026-06-26","firstDate":"2026-06-26","salespersons":[],"history":[{"date":"2026-06-26","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_468","name":"JOHN RENOS ANAK NOSEI","phone":"601112615300","totalQty":8,"totalSpent":44,"lastDate":"2026-06-25","firstDate":"2026-06-25","salespersons":[],"history":[{"date":"2026-06-25","qty":8,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_469","name":"MUHAMMAD ZULHELMI BIN MUSTAFA","phone":"601125150840","totalQty":6,"totalSpent":33,"lastDate":"2026-06-25","firstDate":"2026-06-25","salespersons":[],"history":[{"date":"2026-06-25","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_470","name":"BONG MIN JOON","phone":"60167194774","totalQty":3,"totalSpent":16.5,"lastDate":"2026-06-25","firstDate":"2026-06-25","salespersons":[],"history":[{"date":"2026-06-25","qty":3,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_471","name":"HAM POH CHEE","phone":"60168850610","totalQty":1,"totalSpent":5.5,"lastDate":"2026-06-25","firstDate":"2026-06-25","salespersons":[],"history":[{"date":"2026-06-25","qty":1,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_472","name":"HIU MEE LING","phone":"60102881197","totalQty":1,"totalSpent":99,"lastDate":"2026-06-24","firstDate":"2026-06-24","salespersons":[],"history":[{"date":"2026-06-24","qty":1,"price":99,"pack":"116075 - BOX20"}]},{"id":"OX_CUST_473","name":"PATRICIA AINA ANAK AWAIL","phone":"60109682771","totalQty":8,"totalSpent":44,"lastDate":"2026-06-24","firstDate":"2026-06-24","salespersons":[],"history":[{"date":"2026-06-24","qty":8,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_474","name":"MENGGIN ANAK LIMAY","phone":"60195671143","totalQty":6,"totalSpent":33,"lastDate":"2026-06-24","firstDate":"2026-06-24","salespersons":[],"history":[{"date":"2026-06-24","qty":6,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_475","name":"chen kin fatt","phone":"60168538233","totalQty":4,"totalSpent":22,"lastDate":"2026-06-24","firstDate":"2026-06-23","salespersons":[],"history":[{"date":"2026-06-24","qty":2,"price":5.5,"pack":"116075 - SAC"},{"date":"2026-06-23","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_476","name":"IDRIS BIN BOJENG","phone":"60106632231","totalQty":4,"totalSpent":22,"lastDate":"2026-06-24","firstDate":"2026-06-24","salespersons":[],"history":[{"date":"2026-06-24","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_477","name":"ZUNIKA ANAK JOHEEN","phone":"60104377014","totalQty":4,"totalSpent":22,"lastDate":"2026-06-24","firstDate":"2026-06-24","salespersons":[],"history":[{"date":"2026-06-24","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_478","name":"STEVE NICHELSON ANAK AMBU","phone":"60128003360","totalQty":7,"totalSpent":38.5,"lastDate":"2026-06-23","firstDate":"2026-06-23","salespersons":[],"history":[{"date":"2026-06-23","qty":7,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_479","name":"SITI MARIAM BINTI RADUAN","phone":"60135772965","totalQty":4,"totalSpent":22,"lastDate":"2026-06-23","firstDate":"2026-06-23","salespersons":[],"history":[{"date":"2026-06-23","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_480","name":"CHONG LEE SAN","phone":"60168621118","totalQty":4,"totalSpent":22,"lastDate":"2026-06-23","firstDate":"2026-06-23","salespersons":[],"history":[{"date":"2026-06-23","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_481","name":"KAMAL BIN DZULKIPLI","phone":"60178572482","totalQty":4,"totalSpent":22,"lastDate":"2026-06-23","firstDate":"2026-06-23","salespersons":[],"history":[{"date":"2026-06-23","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_482","name":"LEW TOH CHIN","phone":"60109693188","totalQty":4,"totalSpent":22,"lastDate":"2026-06-23","firstDate":"2026-06-23","salespersons":[],"history":[{"date":"2026-06-23","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_483","name":"VOON LI HWA","phone":"60162466088","totalQty":5,"totalSpent":27.5,"lastDate":"2026-06-22","firstDate":"2026-06-22","salespersons":[],"history":[{"date":"2026-06-22","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_484","name":"PUTERI AISYAH BINTI ABDULLAH MOHAMAD SARUDIN","phone":"60125124460","totalQty":5,"totalSpent":27.5,"lastDate":"2026-06-22","firstDate":"2026-06-22","salespersons":[],"history":[{"date":"2026-06-22","qty":5,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_485","name":"ALAM ANAK MEDAN","phone":"60198586279","totalQty":4,"totalSpent":22,"lastDate":"2026-06-22","firstDate":"2026-06-22","salespersons":[],"history":[{"date":"2026-06-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_486","name":"VALENTIN LAI WEI TING","phone":"60168574840","totalQty":4,"totalSpent":22,"lastDate":"2026-06-22","firstDate":"2026-06-22","salespersons":[],"history":[{"date":"2026-06-22","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_487","name":"ERIC LIEW LI YUAN","phone":"601110562969","totalQty":2,"totalSpent":11,"lastDate":"2026-06-22","firstDate":"2026-06-22","salespersons":[],"history":[{"date":"2026-06-22","qty":2,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_488","name":"NORIA USAT","phone":"601126017898","totalQty":4,"totalSpent":22,"lastDate":"2026-06-21","firstDate":"2026-06-21","salespersons":[],"history":[{"date":"2026-06-21","qty":4,"price":5.5,"pack":"116075 - SAC"}]},{"id":"OX_CUST_489","name":"LAU KIM HUAT","phone":"601172589733","totalQty":3,"totalSpent":16.5,"lastDate":"2026-06-21","firstDate":"2026-06-21","salespersons":[],"history":[{"date":"2026-06-21","qty":3,"price":5.5,"pack":"116075 - SAC"}]}]
};

// ─── SURNAMES & MALAYSIAN NAME CLASSIFIER ─────────────────────────────────────
const PROMO_CHINESE_SURNAMES = new Set([
  'ah','ang','au','aw','bai','ban','bao','bee','beh','biu','boey','bok','bong','boon','bui','cha','chai','cham','chan','chang','chao',
  'chau','chaw','chea','chee','cheah','chen','cheng','cheo','cheok','cheong','chew','chi','chia','chiam','chiang','chiao','chien','chieng','chiew',
  'chin','ching','chiong','chiu','cho','choi','chok','chong','choo','chooi','choon','choong','chou','chow','choy','chu','chua','chuah',
  'chuan','chui','chun','chung','chuo','da','dai','dan','dang','ding','dong','doo','du','duan','eng','eow','er','fam','fan','fang','fei',
  'feng','fok','fong','foo','foon','fu','fui','fung','gan','goh','gong','guan','gui','guo','ha','hai','han','hang','hau','he','hee','heng','heo',
  'hew','hiew','hii','hin','ho','hoe','hoh','hoke','hom','hon','hong','hoo','hoon','hor','how','hu','hua','huan','huang','hui','hung',
  'hwa','hwan','hwang','jee','jeong','jia','jiang','jiao','jin','jio','jiong','jong','jun','ka','kam','kan','kang','kao','kau','ke','kee',
  'keng','keo','kew','kha','khaw','kheng','khew','khiu','kho','khoo','khor','khou','khow','khu','kia','kian','kiang','kie','kien',
  'kiew','kii','kim','kin','king','kiong','kiu','ko','koa','koe','koff','koh','kok','kon','kong','koo','kooi','koon','kow','ku',
  'kua','kuan','kuang','kueh','kuek','kui','kun','kung','kuo','kuok','kwan','kwee','kwek','kwo','kwok','kwon','kwong','la','lai','lam','lan',
  'lang','lao','lau','law','le','leang','lee','lei','leng','leo','leok','leong','leow','leung','lew','li','lian','liao','liaw','lie','lien',
  'liew','lii','lim','lin','ling','lio','liong','liu','lo','loh','loi','lok','loke','long','loo','looi','look','loon','low','lu','lua',
  'lui','luk','lum','lun','lung','luo','ma','mai','mak','man','mang','mao','mau','meh','mei','meng','mi','miao','miew','min',
  'ming','mo','moey','moi','mok','mou','mu','mui','na','nan','neo','neoh','ng','ngai','ngan','ngi','ngiam','ngieng','ngiew','ngoh','ngu',
  'ngui','ni','nie','nii','ning','niu','nong','nyuk','ong','ooi','ou','pa','pai','pak','pan','pang','pao','pau','pe','pee','peh','pei','pek',
  'peng','peo','peow','pha','phan','phang','phi','phoon','phua','phuah','phui','pi','pian','piau','pie','pien','pin','ping','piong',
  'po','poh','pok','pong','poo','poon','pua','puah','pui','pun','pung','qi','qian','qiao','qin','qing','qiu','qu','quan',
  'que','ra','ran','ren','rong','rou','ru','ruan','sa','sai','sam','san','sang','sau','saw','se','see','seh','sek','seng',
  'seo','seok','seong','seow','she','shek','shen','sheng','shi','shih','shim','shin','shing','shiu','sho','shong','shoo',
  'shou','shu','shue','shuk','shum','shun','si','sia','siah','siam','sian','siao','siat','siau','siaw','sie','sien','siew','sii','sik','sim','sin','sing',
  'sio','siong','siow','sit','siu','so','soh','som','son','song','soo','sooi','sook','soon','sou','su','sua','suan','sue','sui',
  'sum','sun','sung','swee','sze','ta','tai','tam','tan','tang','tao','tay','te','tee','teh','teik','tek','teng','teo','teoh','teow','thae',
  'tham','thang','thau','thee','then','theng','thian','thien','thim','thio','thock','thong','thoo','thow','thye','ti','tia','tian','tiang',
  'tiao','tie','tiew','tii','tin','ting','tiong','tiu','tiun','tjho','tjoa','tjen','tjia','tjoeng','to','toh','tok','tong','too',
  'toon','tou','towe','tow','tsai','tsan','tsang','tsao','tse','tsen','tso','tsong','tsui','tu','tuan','tung','tuo','tye','ung','un',
  'voon','vui','vun','wah','wai','wan','wang','wee','wen','weng','wo','woh','won','wong','woo','woon','wu','wui','wun','wung','xi','xia','xian',
  'xiang','xiao','xie','xin','xing','xiong','xu','xuan','xue','xun','yan','yang','yao','yap','yau','ye','yeap','yee','yeh',
  'yen','yeo','yeoh','yeok','yeon','yeong','yeow','yew','yi','yik','yin','ying','yip','yiu','yok','yoke','yong','yoo','yoon','you','young','yu',
  'yuan','yue','yuen','yuk','yun','yung','zhen','zhi','zhou','zhu','zhuang','zou'
]);
const PROMO_AMBIGUOUS_SINGLE_TOKENS = new Set(['wan', 'man', 'dan', 'sam', 'san', 'son', 'sun', 'young', 'king', 'long', 'see', 'un', 'da', 'la', 'ma', 'na', 'pa', 'ra', 'sa', 'ta', 'er', 'ha', 'he', 'ka', 'ke', 'ko', 'ku', 'pe', 'pi', 'po', 'se', 'si', 'so', 'su', 'te', 'ti', 'to', 'tu']);

function detectCustomerLanguagePreference(customerName) {
  if (!customerName) return 'bm';
  if (/[\u4e00-\u9fa5]/.test(customerName)) return 'zh';

  const norm = ' ' + customerName.toLowerCase().replace(/[^a-z\s]/g, ' ') + ' ';
  const bmIndicators = [
    ' bin ', ' binti ', ' bte ', ' bt ', ' b ',
    ' anak ', ' a k ', ' ak ', ' a p ', ' ap ', ' a l ', ' al ',
    ' abang ', ' abg ', ' dayang ', ' dyg ', ' awang ', ' awg ', ' pengiran ', ' pg ',
    ' radin ', ' syed ', ' sharifah ', ' tengku ', ' megat ', ' hj ', ' haji ', ' hajah ', ' ustaz ',
    ' mohd ', ' mohammad ', ' mohammed ', ' muhammad ', ' muhamad ', ' mohamad ', ' mhd ', ' md ',
    ' abdullah ', ' abdul ', ' hassan ', ' ahmad ', ' ismail ', ' ibrahim ', ' yusof ', ' yusuf ',
    ' rahman ', ' rahim ', ' karim ', ' hakim ', ' rashid ', ' razak ', ' aziz ', ' azman ', ' azmi ', ' azhar ',
    ' hamid ', ' hamzah ', ' harun ', ' hashim ', ' hussein ', ' hussin ', ' idris ', ' jamal ', ' jamil ',
    ' kamal ', ' kamarul ', ' khairul ', ' latif ', ' majid ', ' mansor ', ' mazlan ', ' mustafa ',
    ' nasir ', ' nazri ', ' nizam ', ' omar ', ' osman ', ' othman ', ' ramli ', ' ridzuan ', ' rosli ', ' roslan ',
    ' saad ', ' sabri ', ' said ', ' salleh ', ' shafie ', ' shah ', ' shamsul ', ' sulaiman ', ' taib ',
    ' wahab ', ' yahya ', ' yaakob ', ' zakaria ',
    ' nor ', ' nur ', ' siti ', ' fatimah ', ' aishah ', ' aminah ', ' farah ', ' halimah ', ' hanisah ', ' hasnah ',
    ' mariam ', ' nadia ', ' nabilah ', ' najwa ', ' rohana ', ' rohayu ', ' roslina ', ' salmah ', ' sarah ',
    ' shahira ', ' syahirah ', ' syafiq ', ' syafiqah ', ' zaiton ', ' zaleha ', ' zurina ',
    ' zainal ', ' zulkifli ', ' hasbi ', ' rabian ',
    ' sdn ', ' bhd ', ' clinic ', ' klinik ', ' pharmacy ', ' farmasi ', ' enterprise ', ' trading ', ' hospital ', ' poliklinik '
  ];
  if (bmIndicators.some(w => norm.includes(w))) return 'bm';

  const words = norm.trim().split(/\s+/).filter(Boolean);
  const matchedChineseWords = words.filter(w => PROMO_CHINESE_SURNAMES.has(w));
  if (matchedChineseWords.length === 0) return 'bm';
  // Guard ambiguous tokens (e.g. Sarawak Malay noble prefix "Wan" or Western word "Young") when it is the ONLY match
  if (matchedChineseWords.length === 1 && PROMO_AMBIGUOUS_SINGLE_TOKENS.has(matchedChineseWords[0])) {
    return 'bm';
  }
  return 'zh';
}

// ─── PROMO PHRASE TRANSLATOR ENGINE ───────────────────────────────────────────
function translateEnglishPromo(text) {
  if (!text || !text.trim()) return { bm: '', zh: '' };

  let bm = text;
  let zh = text;

  const patterns = [
    // Buy X Free Y
    {
      regex: /\bbuy\s+(\d+)\s*(tins?|cans?|bottles?|boxes?|packs?|items?|units?)?\s*(free|get free)\s*(\d+)\s*(tins?|cans?|bottles?|boxes?|packs?|items?|units?)?\b/gi,
      bm: 'Beli $1 $2 Percuma $4 $5',
      zh: '买$1送$4'
    },
    // Buy X at RM Y
    {
      regex: /\bbuy\s+(\d+)\s*(tins?|cans?|bottles?|boxes?|packs?|items?|units?)?\s*(at|for|only)?\s*rm\s*(\d+(?:\.\d{2})?)\b/gi,
      bm: 'Beli $1 $2 pada harga RM$4',
      zh: '买$1特价 RM$4'
    },
    // Save RM X
    {
      regex: /\b(save|saving)\s*rm\s*(\d+(?:\.\d{2})?)\b/gi,
      bm: 'Jimat RM$2',
      zh: '节省 RM$2'
    },
    // Free Shaker / Free Gift
    {
      regex: /\b(free|complimentary)\s+(shaker(?:\s+cup)?|bottle)\b/gi,
      bm: 'Percuma Shaker Cup',
      zh: '免费赠送摇摇杯'
    },
    {
      regex: /\b(free|complimentary)\s+(gift|item)\b/gi,
      bm: 'Percuma Hadiah Eksklusif',
      zh: '免费赠送精美礼品'
    },
    // Special Offer / Promotion / Discount
    {
      regex: /\b(special offer|special promotion|promo deal)\b/gi,
      bm: 'Tawaran Istimewa',
      zh: '特别特惠'
    },
    {
      regex: /\b(special discount|exclusive discount)\b/gi,
      bm: 'Diskaun Khas',
      zh: '独家折扣'
    },
    // While stocks last
    {
      regex: /\b(while stocks? lasts?|limited stocks?|until stocks? last)\b/gi,
      bm: 'Sementara stok masih ada',
      zh: '存货有限，售完即止'
    },
    // Member price / For members
    {
      regex: /\b(member price|for members|members? only)\b/gi,
      bm: 'Harga Khas Ahli PMG',
      zh: 'PMG 会员专享价'
    },
    // Limited time offer
    {
      regex: /\b(limited time offer|limited time only)\b/gi,
      bm: 'Tawaran Masa Terhad',
      zh: '限时特惠'
    },
    // Valid until
    {
      regex: /\b(valid until|valid till|valid to)\b/gi,
      bm: 'Sah sehingga',
      zh: '优惠有效期至'
    }
  ];

  patterns.forEach(p => {
    bm = bm.replace(p.regex, p.bm);
    zh = zh.replace(p.regex, p.zh);
  });

  const wordMap = [
    { en: /\btins?\b/gi, bm: 'Tin', zh: '罐' },
    { en: /\bcans?\b/gi, bm: 'Tin', zh: '罐' },
    { en: /\bbottles?\b/gi, bm: 'Botol', zh: '瓶' },
    { en: /\bboxes?\b/gi, bm: 'Kotak', zh: '盒' },
    { en: /\bpacks?\b/gi, bm: 'Pek', zh: '包' },
    { en: /\beach\b/gi, bm: 'setiap satu', zh: '每罐' },
    { en: /\bfree\b/gi, bm: 'Percuma', zh: '免费赠送' },
    { en: /\bonly\b/gi, bm: 'sahaja', zh: '而已' },
    { en: /\band\b/gi, bm: 'dan', zh: '与' },
    { en: /\bwith\b/gi, bm: 'dengan', zh: '附赠' }
  ];

  wordMap.forEach(w => {
    bm = bm.replace(w.en, w.bm);
    zh = zh.replace(w.en, w.zh);
  });

  bm = bm.replace(/\s+/g, ' ').trim();
  zh = zh.replace(/\s+/g, ' ').trim();

  return { bm, zh };
}

// ─── STANDARD MULTILINGUAL PROMOTIONAL TEMPLATES ──────────────────────────────
const PROMO_DEFAULT_TEMPLATES = {
  bm: `Salam sejahtera {name}, dari PMG Pharmacy {branch}! 👋

Berita baik! Produk kegemaran anda *{product}* kini ada *TAWARAN ISTIMEWA / PROMOSI KHAS* terhad! 🌟

✨ *Tawaran Istimewa:*
{offer_details}

📅 *Tempoh Promosi:*
{promo_period}

📍 *Lokasi:*
PMG Pharmacy {branch}

📞 *Hubungi:*
{contact}

{booking_cta}

Stok adalah terhad (siapa cepat, dia dapat). Jika anda ingin kami simpankan stok terlebih dahulu untuk anda, atau ingin membuat pesanan untuk penghantaran, boleh terus tempah melalui pautan di atas atau balas WhatsApp ini ya!

Terima kasih atas sokongan anda kepada PMG Pharmacy {branch}. Semoga anda sekeluarga sihat dan ceria selalu! 😊`,

  zh: `您好 {name}，这里是 PMG Pharmacy {branch}（PMG 药剂行）！👋

好消息通知您！您之前常购买的营养品 *{product}* 现正进行 *限时特别特惠 / 促销回馈*！🌟

✨ *特别特惠详情：*
{offer_details}

📅 *优惠日期：*
{promo_period}

📍 *门店地点：*
PMG Pharmacy {branch}

📞 *联络电话：*
{contact}

{booking_cta}

存货有限，先到先得。如果您需要我们提前为您保留存货，或安排送货上门，欢迎点击上方链接在线预留，或直接回复此 WhatsApp 信息通知我们！

感谢您一直以来对 PMG Pharmacy {branch} 的支持与信任！祝您与家人身体健康，平安喜乐！😊`,

  bilingual: `Salam sejahtera & 您好 {name}!
Dari PMG Pharmacy {branch}（PMG 药剂行）👋

🌟 *TAWARAN ISTIMEWA / 限时特别特惠* 🌟
Produk kegemaran anda / 您关注的优质产品：
*{product}*

✨ *Tawaran / 特惠详情：*
{offer_details}

📅 *Tempoh / 优惠日期：*
{promo_period}

📍 *Lokasi / 门店：*
PMG Pharmacy {branch}

📞 *Hubungi / 联络电话：*
{contact}

{booking_cta}

Stok terhad, siapa cepat dia dapat. Boleh terus tempah melalui pautan di atas atau balas WhatsApp ini untuk simpan stok ya!

存货有限，先到先得。欢迎点击上方链接在线留货，或直接回复此 WhatsApp！

Terima kasih atas sokongan anda kepada PMG Pharmacy {branch} / 感谢您对 PMG Pharmacy {branch} 的支持，祝您与家人健康平安！😊`,

  en: `Dear {name}, greetings from PMG Pharmacy {branch}! 👋

Great news! Your favorite product *{product}* is currently having a *SPECIAL LIMITED-TIME OFFER*! 🌟

✨ *Special Offer:*
{offer_details}

📅 *Validity Period:*
{promo_period}

📍 *Location:*
PMG Pharmacy {branch}

📞 *Contact Us:*
{contact}

{booking_cta}

Stocks are limited on a first-come, first-served basis. Tap the booking link above to reserve your stock online, or reply directly to this WhatsApp message!

Thank you for trusting PMG Pharmacy {branch} for your healthcare needs. Wishing you great health and happiness always! 😊`
};

// ─── STATE MANAGEMENT ─────────────────────────────────────────────────────────
const STORAGE_PROMO_CAMPAIGNS = 'pmg_promo_custom_campaigns';
const STORAGE_PROMO_ACTIVE_ID = 'pmg_promo_active_campaign_id';
const STORAGE_PROMO_PROGRESS   = 'pmg_promo_broadcast_progress';
const STORAGE_PROMO_COMPOSER   = 'pmg_promo_composer_state';
const STORAGE_PROMO_POSTER     = 'pmg_promo_poster_data';
const STORAGE_PROMO_POSTER_BM  = 'pmg_promo_poster_data_bm';
const STORAGE_PROMO_POSTER_ZH  = 'pmg_promo_poster_data_zh';
const STORAGE_SHEEP_SEEDED_V1    = 'pmg_promo_sheep_placenta_seeded_v1';
const STORAGE_FLEXSURE_SEEDED_V1 = 'pmg_promo_flexsure_gold_seeded_v1';
const STORAGE_FLEXSURE_SEEDED_V2 = 'pmg_promo_flexsure_gold_seeded_v2';
const STORAGE_OXXYMAX_SEEDED_V1  = 'pmg_promo_oxxymax_28dec2026_seeded_v1';
const STORAGE_PROMO_OPTOUTS      = 'pmg_promo_optout_phones_v1';
const STORAGE_PROMO_SEND_LOG     = 'pmg_promo_send_log_v1';
const STORAGE_PROMO_ANTIBAN      = 'pmg_promo_antiban_config_v1';
const STORAGE_PROMO_PRESET_CUSTOMERS = 'pmg_promo_preset_customers_v1';
const STORAGE_AIRDOC_AUTO_LANG_V1 = 'pmg_promo_airdoc_auto_lang_v1';
const STORAGE_PROMO_BOOKING_CONFIG = 'pmg_promo_booking_config_v1';
const PROMO_BOOKING_CATALOG_VAULT_KEY = 'PMG_PROMO_BOOKING_CATALOG_KS01';

let promoBookingConfigMap = {}; // { [campaignId]: { enabled, slug, customShortUrl, items: [...] } }
let promoCampaigns = [];
let promoActiveCampaign = null;
let promoPresetCustomerOverrides = {}; // { [presetCampaignId]: Array<Customer> }
let promoCachedPosterBlob = null;
let promoCachedPosterBlobBm = null;
let promoCachedPosterBlobZh = null;
let promoComposerState = {
  campaignId: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.id,
  language: 'auto', // 'auto' (smart customer match) | 'bm' | 'zh' | 'bilingual' | 'en' | 'custom'
  offerDetails: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultOfferDetails,
  offerDetailsEn: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultOfferDetailsEn,
  offerDetailsBm: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultOfferDetailsBm,
  offerDetailsZh: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultOfferDetailsZh,
  promoPeriod: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultPromoPeriod,
  branchName: 'Kota Sentosa',
  shopPhone: '+60149773924',
  pharmacistPhone: '01110990693',
  pharmacistName: 'William',
  posterUrl: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultPosterUrlBm,
  posterFileName: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultPosterNameBm,
  posterUrlBm: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultPosterUrlBm,
  posterFileNameBm: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultPosterNameBm,
  posterUrlZh: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultPosterUrlZh,
  posterFileNameZh: OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.defaultPosterNameZh,
  autoCopyPoster: true,
  reuseWaTab: true,
  customText: '',
  templates: {
    bm: '',
    zh: '',
    bilingual: '',
    en: '',
    custom: ''
  },
  nameFormat: 'title'
};
let promoProgressMap = {}; // { [campaignId]: { [customerId]: { sent: true, sentAt: '...', langOverride: 'bm'|'zh' } } }
let promoAntiBanConfig = {
  enabled: true,            // Dynamic conversational variations ON by default
  mode: 'warmup',           // 'warmup' (15/day, 40-65s) | 'standard' (30/day, 30-50s) | 'off'
  optOutFooterMode: 'link', // 'link' (shortened 1-click self-opt-out URL) | 'text' (Reply STOP only) | 'off'
  aiVariations: { bm: [], zh: [], en: [], bilingual: [] },
  aiVariationsCampaignId: '',
  aiVariationsByCampaign: {} // { [campaignId]: { bm: [], zh: [], en: [], bilingual: [], generatedAt: '' } }
};
let promoCustomerAiRewriteMap = {}; // { [`${campaignId}::${customerId}`]: rewrittenBody }
let promoOptOutMap = {}; // { [normalizedPhone60...]: { phone, name, optedOutAt, source: 'customer_self_link'|'staff_manual' } }
let promoSendLog = [];   // [{ date: 'YYYY-MM-DD', ts: 1234567890, phone: '601...', campaignId: '...' }]
let promoCustomerVariantOffset = {}; // { [customerId]: number } incremented by Shuffle button
let promoCooldownUntil = 0;
let promoCooldownTimer = null;

let promoFilter = {
  search: '',
  status: 'all', // 'all' | 'pending' | 'sent' | 'optout'
  loyalty: 'all', // 'all' | 'vip' | 'regular' | 'single'
  language: 'all', // 'all' | 'zh' | 'bm'
  sortBy: 'recent' // 'recent' | 'qty_desc' | 'spent_desc' | 'name_asc'
};
let promoPreviewCustomerId = null;
let promoCurrentPage = 1;
const PROMO_PAGE_SIZE = 50;

const PMG_PROMO_CLOUD_URL = (typeof window !== 'undefined' && window.PMG_SCHEDULE_API_URL) || 'https://script.google.com/macros/s/AKfycbyYfM2i7OXo6WojdLv7KwohWD4qnPfwsq-dCH6ECoEhtPnfKJnM8jKCzOC_dB9hSljVdQ/exec';
const PROMO_CLOUD_VAULT_KEY = 'PMG_PROMO_BROADCAST_VAULT_KS01';
const PROMO_PROGRESS_CLOUD_VAULT_KEY = 'PMG_PROMO_PROGRESS_VAULT_KS01';
const PROMO_OPTOUT_CLOUD_VAULT_KEY = 'PMG_PROMO_OPTOUT_VAULT_KS01';
let promoGoogleCloudSynced = false;
let promoCloudPushTimer = null;
let promoProgressCloudPushTimer = null;
let promoLivePollTimerId = null;
let promoLastLivePollMs = 0;
let promoLiveListenersBound = false;
let promoCampaignResetMap = {}; // { [campaignId]: isoTimestamp }

function getPromoCurrentStaffLabel() {
  try {
    if (typeof window !== 'undefined' && typeof window.getSession === 'function') {
      const s = window.getSession();
      if (s && (s.name || s.username)) return String(s.name || s.username).trim();
    }
  } catch (_) {}
  return String((promoComposerState && promoComposerState.pharmacistName) || 'Staff').trim() || 'Staff';
}

function resolvePromoAssetUrl(assetPath) {
  if (!assetPath) return '';
  if (assetPath.startsWith('data:') || assetPath.startsWith('http') || assetPath.startsWith('blob:') || assetPath.startsWith('/')) {
    return assetPath;
  }
  if (typeof window !== 'undefined' && window.location && window.location.pathname) {
    if (window.location.pathname.includes('/promo/')) {
      return assetPath.replace(/^promo\//, '');
    }
    if (!assetPath.startsWith('promo/')) {
      return 'promo/' + assetPath;
    }
  }
  return assetPath;
}

// ─── INITIALIZATION ───────────────────────────────────────────────────────────
function initPromoBroadcastModule() {
  // Check if opened by a customer clicking an automatic self-opt-out link (?u=...) or booking link (?book=/?b=)
  try {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const optToken = params.get('u') || params.get('optout') || params.get('unsubscribe');
      if (optToken) {
        initCustomerOptOutPortal(optToken);
        return;
      }
      const bookSlug = (params.get('book') || params.get('b') || params.get('reserve') || '').trim();
      if (bookSlug) {
        const langQ = params.get('lang') ? ('&lang=' + encodeURIComponent(params.get('lang'))) : '';
        const target = '../book/?c=' + encodeURIComponent(bookSlug) + langQ;
        if (window.location && typeof window.location.replace === 'function') {
          window.location.replace(target);
        }
        return;
      }
    }
  } catch (_) {}

  loadPromoBookingConfig();
  loadPromoAntiBanConfig();
  loadPromoOptOuts();
  loadPromoSendLog();
  loadPromoCampaigns();
  loadPromoComposerState();
  loadPromoProgress();
  loadPromoPoster();
  renderPromoBroadcastUI();
  renderPromoAntiBanShieldUI();
  renderPromoBookingConfigCard();
  if (typeof initPromoAutoPilot === 'function') {
    initPromoAutoPilot();
  }
  if (typeof window !== 'undefined' && window.pmgPromoBookings && typeof window.pmgPromoBookings.initHubBookings === 'function') {
    window.pmgPromoBookings.initHubBookings();
  }
  // Auto check OneDrive & Google Cloud sync (including live progress & customer self-opt-outs!) in background
  checkOneDriveSyncStatusQuiet();
  bindPromoLiveProgressListeners();
  pullPromoOptOutsFromGoogleCloud(true).catch(() => {});
  pullPromoBroadcastFromGoogleCloud(true).catch(() => {});
  setTimeout(() => {
    try { prewarmCampaignBookingShortUrl(promoActiveCampaign, true); } catch (_) {}
    try { prewarmUpcomingOptOutShortUrls(6); } catch (_) {}
  }, 800);
}
window.initPromoBroadcastModule = initPromoBroadcastModule;

function isPresetCampaignId(id) {
  return (
    id === OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.id ||
    id === AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN.id ||
    id === FLEXSURE_GOLD_PRESET_CAMPAIGN.id ||
    id === SHEEP_PLACENTA_PRESET_CAMPAIGN.id ||
    id === NUTRI_ALPHA_PRESET_CAMPAIGN.id
  );
}

function loadPromoPresetCustomerOverrides() {
  promoPresetCustomerOverrides = {};
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_PRESET_CUSTOMERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        promoPresetCustomerOverrides = parsed;
      }
    }
  } catch (e) {
    console.warn('[PMG Promo] Error loading preset customer overrides:', e);
  }
}

function savePromoPresetCustomerOverrides() {
  try {
    localStorage.setItem(STORAGE_PROMO_PRESET_CUSTOMERS, JSON.stringify(promoPresetCustomerOverrides));
    schedulePromoGoogleCloudPush();
  } catch (e) {
    console.error('[PMG Promo] Failed to save preset customer overrides:', e);
  }
}

function applyCampaignDefaultsToComposer(campaign, saveState = true) {
  if (!campaign) return;
  const prevCampaignId = promoComposerState.campaignId || '';
  promoComposerState.campaignId = campaign.id || '';
  if (campaign.defaultLanguage) {
    promoComposerState.language = campaign.defaultLanguage;
  } else if (prevCampaignId === AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN.id && promoComposerState.language === 'bilingual') {
    promoComposerState.language = 'auto';
  }
  // Reset cached template overrides when switching across campaigns so health_screening & product promo templates never bleed into each other
  if (prevCampaignId && prevCampaignId !== campaign.id) {
    promoComposerState.templates = { bm: '', zh: '', bilingual: '', en: '', custom: '' };
  }
  if (campaign.defaultOfferDetailsEn) promoComposerState.offerDetailsEn = campaign.defaultOfferDetailsEn;
  if (campaign.defaultOfferDetailsBm) promoComposerState.offerDetailsBm = campaign.defaultOfferDetailsBm;
  if (campaign.defaultOfferDetailsZh) promoComposerState.offerDetailsZh = campaign.defaultOfferDetailsZh;
  if (campaign.defaultOfferDetails) promoComposerState.offerDetails = campaign.defaultOfferDetails;
  if (campaign.defaultPromoPeriod) promoComposerState.promoPeriod = campaign.defaultPromoPeriod;

  if (campaign.defaultPosterUrlBm !== undefined) {
    promoComposerState.posterUrlBm = campaign.defaultPosterUrlBm;
    promoComposerState.posterFileNameBm = campaign.defaultPosterNameBm || 'poster-en.jpg';
    promoComposerState.posterUrl = campaign.defaultPosterUrlBm;
    promoComposerState.posterFileName = campaign.defaultPosterNameBm || 'poster-en.jpg';
    try {
      localStorage.removeItem(STORAGE_PROMO_POSTER);
      localStorage.removeItem(STORAGE_PROMO_POSTER_BM);
    } catch (_) {}
    preparePosterBlobForSlot('bm', promoComposerState.posterUrlBm);
  }
  if (campaign.defaultPosterUrlZh !== undefined) {
    promoComposerState.posterUrlZh = campaign.defaultPosterUrlZh;
    promoComposerState.posterFileNameZh = campaign.defaultPosterNameZh || 'poster-zh.jpg';
    try {
      localStorage.removeItem(STORAGE_PROMO_POSTER_ZH);
    } catch (_) {}
    preparePosterBlobForSlot('zh', promoComposerState.posterUrlZh);
  }
  if (saveState) savePromoComposerState();
}

function loadPromoCampaigns() {
  loadPromoPresetCustomerOverrides();
  promoCampaigns = [
    OXXYMAX_SENIORCARE_PRESET_CAMPAIGN,
    AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN,
    FLEXSURE_GOLD_PRESET_CAMPAIGN,
    SHEEP_PLACENTA_PRESET_CAMPAIGN,
    NUTRI_ALPHA_PRESET_CAMPAIGN
  ];
  // Hydrate any saved imported customer lists for preset campaigns (e.g. AirDoc chronic-care outreach list)
  promoCampaigns.forEach(c => {
    if (c && c.id && Array.isArray(promoPresetCustomerOverrides[c.id]) && promoPresetCustomerOverrides[c.id].length > 0) {
      c.customers = promoPresetCustomerOverrides[c.id];
    }
  });
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_CAMPAIGNS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        parsed.forEach(c => {
          if (c && c.id && !isPresetCampaignId(c.id)) {
            promoCampaigns.push(c);
          }
        });
      }
    }
  } catch (e) {
    console.warn('[PMG Promo] Error loading custom campaigns:', e);
  }

  let activeId = localStorage.getItem(STORAGE_PROMO_ACTIVE_ID);
  try {
    if (localStorage.getItem(STORAGE_OXXYMAX_SEEDED_V1) !== '1') {
      activeId = OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.id;
      localStorage.setItem(STORAGE_PROMO_ACTIVE_ID, activeId);
    } else if (localStorage.getItem(STORAGE_FLEXSURE_SEEDED_V1) !== '1') {
      activeId = FLEXSURE_GOLD_PRESET_CAMPAIGN.id;
      localStorage.setItem(STORAGE_PROMO_ACTIVE_ID, activeId);
    }
  } catch (_) {}

  if (!activeId) activeId = OXXYMAX_SENIORCARE_PRESET_CAMPAIGN.id;
  promoActiveCampaign = promoCampaigns.find(c => c.id === activeId) || promoCampaigns[0] || OXXYMAX_SENIORCARE_PRESET_CAMPAIGN;
}

function saveCustomPromoCampaigns() {
  try {
    const customOnly = promoCampaigns.filter(c => !c.isPreset);
    localStorage.setItem(STORAGE_PROMO_CAMPAIGNS, JSON.stringify(customOnly));
    schedulePromoGoogleCloudPush();
  } catch (e) {
    console.error('[PMG Promo] Failed to save custom campaigns:', e);
  }
}

function upgradeLegacyCompactPromoFormatting(state) {
  if (!state || typeof state !== 'object') return false;
  let upgraded = false;

  // Upgrade legacy compact single-line Flexsure Gold offer strings to bulleted multi-line layout
  if (typeof state.offerDetailsBm === 'string' && state.offerDetailsBm.includes('EKSKLUSIF UNTUK AHLI SENIORCARE SAHAJA') && !state.offerDetailsBm.includes('\n')) {
    state.offerDetailsBm = FLEXSURE_GOLD_PRESET_CAMPAIGN.defaultOfferDetailsBm;
    upgraded = true;
  }
  if (typeof state.offerDetailsZh === 'string' && state.offerDetailsZh.includes('只限 SeniorCare 乐龄会员专享') && !state.offerDetailsZh.includes('\n')) {
    state.offerDetailsZh = FLEXSURE_GOLD_PRESET_CAMPAIGN.defaultOfferDetailsZh;
    upgraded = true;
  }
  if (typeof state.offerDetailsEn === 'string' && state.offerDetailsEn.includes('EXCLUSIVE FOR SENIORCARE MEMBERS ONLY') && !state.offerDetailsEn.includes('\n')) {
    state.offerDetailsEn = FLEXSURE_GOLD_PRESET_CAMPAIGN.defaultOfferDetailsEn;
    upgraded = true;
  }
  if (typeof state.offerDetails === 'string' && state.offerDetails.includes('SeniorCare Members Only: ONE DAY SPECIAL') && !state.offerDetails.includes('\n')) {
    state.offerDetails = FLEXSURE_GOLD_PRESET_CAMPAIGN.defaultOfferDetails;
    upgraded = true;
  }

  // Upgrade any cached compact default templates (where ✨, 📅, 📍, 📞 had no blank lines between them)
  if (state.templates && typeof state.templates === 'object') {
    const compactPatterns = [
      {
        key: 'bm',
        marker: '✨ *Tawaran Istimewa:* {offer_details}\n📅 *Tempoh Promosi:* {promo_period}\n📍 *Lokasi:* PMG Pharmacy {branch}\n📞 *Hubungi:* {contact}'
      },
      {
        key: 'zh',
        marker: '✨ *特别特惠详情：* {offer_details}\n📅 *优惠日期：* {promo_period}\n📍 *门店地点：* PMG Pharmacy {branch}\n📞 *联络电话：* {contact}'
      },
      {
        key: 'bilingual',
        marker: '✨ *Tawaran / 特惠详情：* {offer_details}\n📅 *Tempoh / 优惠日期：* {promo_period}\n📍 *Lokasi / 门店：* PMG Pharmacy {branch}\n📞 *Hubungi / 联络电话：* {contact}'
      },
      {
        key: 'en',
        marker: '✨ *Special Offer:* {offer_details}\n📅 *Validity Period:* {promo_period}\n📍 *Location:* PMG Pharmacy {branch}\n📞 *Contact Us:* {contact}'
      }
    ];
    compactPatterns.forEach(({ key, marker }) => {
      if (typeof state.templates[key] === 'string' && state.templates[key].includes(marker)) {
        state.templates[key] = PROMO_DEFAULT_TEMPLATES[key];
        upgraded = true;
      }
    });
  }

  return upgraded;
}

function loadPromoComposerState() {
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_COMPOSER);
    if (raw) {
      const saved = JSON.parse(raw);
      promoComposerState = { ...promoComposerState, ...saved };
      if (saved.templates && typeof saved.templates === 'object') {
        promoComposerState.templates = { ...promoComposerState.templates, ...saved.templates };
      }
    }
    // First-time seed for JH Nutrition OxxyMax Senior Care+ One Day Special (28 Dec 2026) so existing PCs/phones switch cleanly
    if (localStorage.getItem(STORAGE_OXXYMAX_SEEDED_V1) !== '1') {
      applyCampaignDefaultsToComposer(OXXYMAX_SENIORCARE_PRESET_CAMPAIGN, false);
      promoComposerState._updatedAt = '2026-12-21T06:00:00.000Z';
      localStorage.setItem(STORAGE_OXXYMAX_SEEDED_V1, '1');
      localStorage.setItem(STORAGE_FLEXSURE_SEEDED_V1, '1');
      localStorage.setItem(STORAGE_FLEXSURE_SEEDED_V2, '1');
      localStorage.setItem(STORAGE_SHEEP_SEEDED_V1, '1');
      localStorage.setItem(STORAGE_PROMO_COMPOSER, JSON.stringify(promoComposerState));
    } else if (localStorage.getItem(STORAGE_FLEXSURE_SEEDED_V1) !== '1') {
      applyCampaignDefaultsToComposer(FLEXSURE_GOLD_PRESET_CAMPAIGN, false);
      promoComposerState._updatedAt = '2026-11-23T02:20:00.000Z';
      localStorage.setItem(STORAGE_FLEXSURE_SEEDED_V1, '1');
      localStorage.setItem(STORAGE_FLEXSURE_SEEDED_V2, '1');
      localStorage.setItem(STORAGE_SHEEP_SEEDED_V1, '1');
      localStorage.setItem(STORAGE_PROMO_COMPOSER, JSON.stringify(promoComposerState));
    } else if (localStorage.getItem(STORAGE_FLEXSURE_SEEDED_V2) !== '1') {
      const upgraded = upgradeLegacyCompactPromoFormatting(promoComposerState);
      if (upgraded) {
        promoComposerState._updatedAt = '2026-11-23T02:20:00.000Z';
      }
      localStorage.setItem(STORAGE_FLEXSURE_SEEDED_V2, '1');
      localStorage.setItem(STORAGE_PROMO_COMPOSER, JSON.stringify(promoComposerState));
    } else if (upgradeLegacyCompactPromoFormatting(promoComposerState)) {
      localStorage.setItem(STORAGE_PROMO_COMPOSER, JSON.stringify(promoComposerState));
    }
  } catch (e) {
    console.warn('[PMG Promo] Error loading composer state:', e);
  }

  // Ensure contact defaults if missing or empty
  if (!promoComposerState.shopPhone) promoComposerState.shopPhone = '+60149773924';
  if (!promoComposerState.pharmacistPhone) promoComposerState.pharmacistPhone = '01110990693';
  if (!promoComposerState.pharmacistName) promoComposerState.pharmacistName = 'William';
  if (!promoComposerState.branchName) promoComposerState.branchName = 'Kota Sentosa';
  if (!promoComposerState.language) promoComposerState.language = 'auto';
  try {
    const isAirDocActive = (promoComposerState.campaignId === AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN.id) ||
      (promoActiveCampaign && promoActiveCampaign.id === AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN.id);
    if (localStorage.getItem(STORAGE_AIRDOC_AUTO_LANG_V1) !== '1') {
      if (isAirDocActive && promoComposerState.language === 'bilingual') {
        promoComposerState.language = 'auto';
        promoComposerState._updatedAt = new Date().toISOString();
        localStorage.setItem(STORAGE_PROMO_COMPOSER, JSON.stringify(promoComposerState));
      }
      localStorage.setItem(STORAGE_AIRDOC_AUTO_LANG_V1, '1');
    }
  } catch (_) {}
  if (!promoComposerState.templates) {
    promoComposerState.templates = { bm: '', zh: '', bilingual: '', en: '', custom: '' };
  }
}

function savePromoComposerState() {
  try {
    promoComposerState._updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_PROMO_COMPOSER, JSON.stringify(promoComposerState));
    schedulePromoGoogleCloudPush();
  } catch (e) {
    console.warn('[PMG Promo] Error saving composer state:', e);
  }
}

async function preparePosterBlob(dataUrl) {
  return preparePosterBlobForSlot('bm', dataUrl);
}

async function preparePosterBlobForSlot(langSlot, dataUrl) {
  const slot = (langSlot === 'zh') ? 'zh' : 'bm';
  if (!dataUrl) {
    if (slot === 'zh') promoCachedPosterBlobZh = null;
    else {
      promoCachedPosterBlobBm = null;
      promoCachedPosterBlob = null;
    }
    return null;
  }
  const resolvedUrl = resolvePromoAssetUrl(dataUrl);
  try {
    const res = await fetch(resolvedUrl);
    let blob = await res.blob();
    if (blob.type !== 'image/png' && typeof Image !== 'undefined' && typeof document !== 'undefined') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = resolvedUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    }
    if (slot === 'zh') {
      promoCachedPosterBlobZh = blob;
    } else {
      promoCachedPosterBlobBm = blob;
      promoCachedPosterBlob = blob;
    }
    return blob;
  } catch (err) {
    console.warn(`[Promo Poster Pre-Cache ${slot}]`, err);
    return null;
  }
}

function loadPromoPoster() {
  try {
    // Load EN/BM poster from localStorage or active campaign default
    const rawBm = localStorage.getItem(STORAGE_PROMO_POSTER_BM) || localStorage.getItem(STORAGE_PROMO_POSTER);
    if (rawBm) {
      const parsedBm = JSON.parse(rawBm);
      if (parsedBm && parsedBm.dataUrl) {
        promoComposerState.posterUrlBm = parsedBm.dataUrl;
        promoComposerState.posterFileNameBm = parsedBm.fileName || 'promo_poster_bm.png';
        promoComposerState.posterUrl = parsedBm.dataUrl;
        promoComposerState.posterFileName = parsedBm.fileName || 'promo_poster_bm.png';
      }
    } else if (promoActiveCampaign && promoActiveCampaign.defaultPosterUrlBm) {
      promoComposerState.posterUrlBm = promoActiveCampaign.defaultPosterUrlBm;
      promoComposerState.posterFileNameBm = promoActiveCampaign.defaultPosterNameBm || 'sheep-placenta-en.jpg';
      promoComposerState.posterUrl = promoActiveCampaign.defaultPosterUrlBm;
      promoComposerState.posterFileName = promoActiveCampaign.defaultPosterNameBm || 'sheep-placenta-en.jpg';
    }

    // Load Chinese poster from localStorage or active campaign default
    const rawZh = localStorage.getItem(STORAGE_PROMO_POSTER_ZH);
    if (rawZh) {
      const parsedZh = JSON.parse(rawZh);
      if (parsedZh && parsedZh.dataUrl) {
        promoComposerState.posterUrlZh = parsedZh.dataUrl;
        promoComposerState.posterFileNameZh = parsedZh.fileName || 'promo_poster_zh.png';
      }
    } else if (promoActiveCampaign && promoActiveCampaign.defaultPosterUrlZh) {
      promoComposerState.posterUrlZh = promoActiveCampaign.defaultPosterUrlZh;
      promoComposerState.posterFileNameZh = promoActiveCampaign.defaultPosterNameZh || 'sheep-placenta-zh.jpg';
    }

    if (promoComposerState.posterUrlBm) {
      preparePosterBlobForSlot('bm', promoComposerState.posterUrlBm);
    }
    if (promoComposerState.posterUrlZh) {
      preparePosterBlobForSlot('zh', promoComposerState.posterUrlZh);
    }
  } catch (e) {
    console.warn('[PMG Promo] Error loading poster:', e);
  }
}

function savePromoPoster(dataUrl, fileName, langSlot = 'bm') {
  const slot = (langSlot === 'zh') ? 'zh' : 'bm';
  try {
    if (slot === 'zh') {
      promoComposerState.posterUrlZh = dataUrl || '';
      promoComposerState.posterFileNameZh = fileName || '';
      if (dataUrl) {
        localStorage.setItem(STORAGE_PROMO_POSTER_ZH, JSON.stringify({ dataUrl, fileName }));
        preparePosterBlobForSlot('zh', dataUrl);
      } else {
        promoCachedPosterBlobZh = null;
        localStorage.removeItem(STORAGE_PROMO_POSTER_ZH);
      }
    } else {
      promoComposerState.posterUrlBm = dataUrl || '';
      promoComposerState.posterFileNameBm = fileName || '';
      promoComposerState.posterUrl = dataUrl || '';
      promoComposerState.posterFileName = fileName || '';
      if (dataUrl) {
        localStorage.setItem(STORAGE_PROMO_POSTER_BM, JSON.stringify({ dataUrl, fileName }));
        localStorage.setItem(STORAGE_PROMO_POSTER, JSON.stringify({ dataUrl, fileName }));
        preparePosterBlobForSlot('bm', dataUrl);
      } else {
        promoCachedPosterBlobBm = null;
        promoCachedPosterBlob = null;
        localStorage.removeItem(STORAGE_PROMO_POSTER_BM);
        localStorage.removeItem(STORAGE_PROMO_POSTER);
      }
    }
  } catch (e) {
    console.warn('[PMG Promo] Poster image too large for localStorage, keeping in session:', e);
  }
}

function getPosterForLanguage(effLang) {
  if (effLang === 'zh') {
    const url = promoComposerState.posterUrlZh || promoComposerState.posterUrlBm || promoComposerState.posterUrl || '';
    const fileName = promoComposerState.posterFileNameZh || promoComposerState.posterFileNameBm || promoComposerState.posterFileName || '';
    const isZhPoster = Boolean(promoComposerState.posterUrlZh);
    return {
      langSlot: isZhPoster ? 'zh' : 'bm',
      url: resolvePromoAssetUrl(url),
      rawUrl: url,
      fileName,
      blob: isZhPoster ? promoCachedPosterBlobZh : (promoCachedPosterBlobBm || promoCachedPosterBlob)
    };
  }
  const url = promoComposerState.posterUrlBm || promoComposerState.posterUrl || promoComposerState.posterUrlZh || '';
  const fileName = promoComposerState.posterFileNameBm || promoComposerState.posterFileName || promoComposerState.posterFileNameZh || '';
  const isBmPoster = Boolean(promoComposerState.posterUrlBm || promoComposerState.posterUrl);
  return {
    langSlot: isBmPoster ? 'bm' : 'zh',
    url: resolvePromoAssetUrl(url),
    rawUrl: url,
    fileName,
    blob: isBmPoster ? (promoCachedPosterBlobBm || promoCachedPosterBlob) : promoCachedPosterBlobZh
  };
}
window.getPosterForLanguage = getPosterForLanguage;

function loadPromoProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_PROGRESS);
    if (raw) {
      promoProgressMap = JSON.parse(raw) || {};
    }
  } catch (e) {
    console.warn('[PMG Promo] Error loading progress:', e);
    promoProgressMap = {};
  }
}

function savePromoProgress(opts = {}) {
  try {
    localStorage.setItem(STORAGE_PROMO_PROGRESS, JSON.stringify(promoProgressMap));
    if (opts && opts.immediate) {
      pushPromoProgressToGoogleCloud(true, { keepalive: true, skipPrePull: true }).catch(() => {});
      schedulePromoProgressCloudPush(2500);
    } else {
      schedulePromoProgressCloudPush(800);
    }
  } catch (e) {
    console.error('[PMG Promo] Error saving progress:', e);
  }
}

function getCustomerSentStatus(campaignId, customerId) {
  if (!promoProgressMap[campaignId]) return null;
  return promoProgressMap[campaignId][customerId] || null;
}

function setCustomerSentStatus(campaignId, customerId, isSent, notes) {
  if (!promoProgressMap[campaignId]) promoProgressMap[campaignId] = {};
  const nowIso = new Date().toISOString();
  const tKey = `${campaignId}::${customerId}`;
  if (isSent) {
    const existing = promoProgressMap[campaignId][customerId] || {};
    promoProgressMap[campaignId][customerId] = {
      ...existing,
      sent: true,
      sentAt: nowIso,
      updatedAt: nowIso,
      sentBy: getPromoCurrentStaffLabel()
    };
    if (notes) promoProgressMap[campaignId][customerId].notes = notes;
    if (typeof clearPromoTombstone === 'function') clearPromoTombstone('progress', tKey);
  } else {
    if (typeof recordPromoTombstone === 'function') recordPromoTombstone('progress', tKey);
    if (promoProgressMap[campaignId][customerId]) {
      delete promoProgressMap[campaignId][customerId].sent;
      delete promoProgressMap[campaignId][customerId].sentAt;
      delete promoProgressMap[campaignId][customerId].sentBy;
      delete promoProgressMap[campaignId][customerId].notes;
      if (promoProgressMap[campaignId][customerId].langOverride) {
        promoProgressMap[campaignId][customerId].updatedAt = nowIso;
      } else {
        delete promoProgressMap[campaignId][customerId];
      }
    }
  }
  savePromoProgress({ immediate: true });
  renderPromoKpis();
}

function setCustomerLanguageOverride(campaignId, customerId, lang) {
  if (!promoProgressMap[campaignId]) promoProgressMap[campaignId] = {};
  if (!promoProgressMap[campaignId][customerId]) {
    promoProgressMap[campaignId][customerId] = {};
  }
  promoProgressMap[campaignId][customerId].langOverride = lang;
  promoProgressMap[campaignId][customerId].updatedAt = new Date().toISOString();
  savePromoProgress();
  renderPromoKpis();
  renderPromoCustomerTable();
  renderPromoChatPreview();
}

// ─── FORMATTING & UTILITIES ───────────────────────────────────────────────────
function escHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTitleCase(str) {
  if (!str) return '';
  const lowerWords = ['bin', 'binti', 'bt', 'anak', 'ak', 'dan', 'of', 'and'];
  return str.toLowerCase().split(/\s+/).map((word, idx) => {
    if (idx > 0 && lowerWords.includes(word)) return word;
    return word.charAt(0).toUpperCase() + word.slice(1);
  }).join(' ');
}

function cleanPhoneForWhatsApp(raw) {
  if (!raw) return '';
  let cleaned = String(raw).replace(/[^0-9]/g, '');
  if (cleaned.startsWith('60601') && cleaned.length >= 12) cleaned = cleaned.slice(2);
  if (cleaned.startsWith('0060')) cleaned = cleaned.slice(2);
  if (cleaned.startsWith('01')) cleaned = '60' + cleaned.slice(1);
  else if (cleaned.startsWith('08')) cleaned = '60' + cleaned.slice(1);
  else if (cleaned.startsWith('1') && cleaned.length >= 9 && cleaned.length <= 11) cleaned = '60' + cleaned;
  return cleaned;
}

function validatePhoneNumber(raw) {
  const cleanPhone = cleanPhoneForWhatsApp(raw);
  const isMobile = cleanPhone.startsWith('601') && cleanPhone.length >= 10 && cleanPhone.length <= 13;
  const isLandline = cleanPhone.startsWith('608') || cleanPhone.startsWith('603');
  return {
    cleanPhone,
    valid: isMobile,
    isLandline,
    displayPhone: raw ? String(raw).trim() : 'No phone'
  };
}

function getCleanBranchShortName() {
  const raw = String((promoComposerState && promoComposerState.branchName) || 'Kota Sentosa').trim();
  const stripped = raw.replace(/^pmg\s+pharmacy\s+/i, '').replace(/^pmg\s+/i, '').trim();
  return stripped || 'Kota Sentosa';
}

function getFullBranchBrandName() {
  return `PMG Pharmacy ${getCleanBranchShortName()}`;
}

function getFormattedContactString(lang) {
  const shop = promoComposerState.shopPhone || '+60149773924';
  const pharm = promoComposerState.pharmacistPhone || '01110990693';
  const pharmName = promoComposerState.pharmacistName || 'William';
  const branch = getCleanBranchShortName();

  if (lang === 'zh') {
    return `• PMG ${branch} 柜台：${shop}\n• 药剂师 ${pharmName}：${pharm}`;
  }
  if (lang === 'bilingual') {
    return `• Cawangan / 柜台：${shop}\n• Farmasis / 药剂师 ${pharmName}：${pharm}`;
  }
  if (lang === 'en') {
    return `• Branch Hotline: ${shop}\n• Pharmacist ${pharmName}: ${pharm}`;
  }
  return `• Cawangan: ${shop}\n• Farmasis ${pharmName}: ${pharm}`;
}

// ─── SHORT READABLE PROMO BOOKING LINK & NON-PII STAFF BOOKING CATALOG ───────
function loadPromoBookingConfig() {
  promoBookingConfigMap = {};
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_BOOKING_CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        promoBookingConfigMap = parsed;
      }
    }
  } catch (_) {
    promoBookingConfigMap = {};
  }
}

function savePromoBookingConfig() {
  try {
    localStorage.setItem(STORAGE_PROMO_BOOKING_CONFIG, JSON.stringify(promoBookingConfigMap));
  } catch (_) {}
}

function getCampaignBookingSlug(campaign) {
  if (!campaign) return 'promo';
  if (campaign.bookingSlug && typeof campaign.bookingSlug === 'string') {
    return campaign.bookingSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 18) || 'promo';
  }
  const saved = promoBookingConfigMap && promoBookingConfigMap[campaign.id];
  if (saved && saved.slug) {
    return String(saved.slug).trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 18) || 'promo';
  }
  const base = String(campaign.id || campaign.productName || 'promo').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 18);
  return base || 'promo';
}

function getDefaultBookableItemsForCampaign(campaign) {
  if (!campaign || campaign.campaignType === 'health_screening') return [];
  const promoP = Number(campaign.promoPrice ?? campaign.defaultPrice ?? 0) || 0;
  const normalP = Number(campaign.normalPrice ?? campaign.defaultPrice ?? promoP) || promoP;
  return [{
    itemCode: String(campaign.productCode || '').trim(),
    itemName: String(campaign.productName || campaign.name || 'Promo Item').trim(),
    packSize: String(campaign.packSize || '').trim(),
    promoPrice: promoP,
    normalPrice: normalP,
    active: true
  }];
}

function getCampaignBookingConfig(campaign) {
  if (!campaign) return { enabled: false, slug: 'promo', customShortUrl: '', items: [] };
  if (campaign.campaignType === 'health_screening') {
    return { enabled: false, slug: '', customShortUrl: '', items: [] };
  }
  const existing = (promoBookingConfigMap && promoBookingConfigMap[campaign.id]) || {};
  const defaultItems = getDefaultBookableItemsForCampaign(campaign);
  const items = (Array.isArray(existing.items) && existing.items.length > 0) ? existing.items : defaultItems;
  return {
    enabled: existing.enabled !== undefined ? Boolean(existing.enabled) : (campaign.bookingEnabled !== false),
    slug: existing.slug || getCampaignBookingSlug(campaign),
    customShortUrl: String(existing.customShortUrl || '').trim(),
    items: items
  };
}

function isCampaignBookingEnabled(campaign) {
  if (!campaign) return false;
  if (campaign.campaignType === 'health_screening') return false;
  const cfg = getCampaignBookingConfig(campaign);
  return cfg.enabled !== false;
}

function getPromoBookingPortalBaseUrl() {
  let baseUrl = 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/book/';
  try {
    if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.origin) && !/localhost|127\.0\.0\.1|pmg-hub\.local/i.test(window.location.hostname || '')) {
      const pathStr = window.location.pathname || '';
      if (pathStr.includes('/promo')) {
        baseUrl = window.location.origin + pathStr.replace(/\/promo\/?.*$/, '/book/');
      } else {
        baseUrl = window.location.origin + pathStr.replace(/\/[^/]*$/, '/book/');
      }
    }
  } catch (_) {}
  return baseUrl;
}

function buildCampaignPromoBookingUrl(campaign) {
  if (!campaign) return '';
  if (campaign.campaignType === 'health_screening') {
    return campaign.defaultBookingUrl || AIRDOC_BOOKING_URL;
  }
  const cfg = getCampaignBookingConfig(campaign);
  if (cfg.customShortUrl && /^https?:\/\//i.test(cfg.customShortUrl)) {
    return cfg.customShortUrl;
  }
  const slug = cfg.slug || getCampaignBookingSlug(campaign);
  return `${getPromoBookingPortalBaseUrl()}?c=${encodeURIComponent(slug)}`;
}

function getCampaignBookingShortAlias(campaign) {
  const slug = getCampaignBookingSlug(campaign).replace(/[^a-zA-Z0-9]/g, '_').slice(0, 18);
  const alias = `pmg_ks01_${slug || 'promo'}`;
  return /^[a-zA-Z0-9_]{5,30}$/.test(alias) ? alias : 'pmg_ks01_promo';
}

function getCampaignPromoBookingShortUrl(campaign) {
  if (!campaign) return '';
  if (campaign.campaignType === 'health_screening') {
    const airUrl = campaign.defaultBookingUrl || AIRDOC_BOOKING_URL;
    return (typeof window !== 'undefined' && typeof window.pmgGetCachedShortUrl === 'function')
      ? (window.pmgGetCachedShortUrl(airUrl) || airUrl)
      : airUrl;
  }
  const cfg = getCampaignBookingConfig(campaign);
  if (cfg.customShortUrl && /^https?:\/\//i.test(cfg.customShortUrl)) {
    return cfg.customShortUrl;
  }
  const rawUrl = buildCampaignPromoBookingUrl(campaign);
  if (!rawUrl) return '';
  if (typeof window !== 'undefined' && typeof window.pmgGetCachedShortUrl === 'function') {
    return window.pmgGetCachedShortUrl(rawUrl) || rawUrl;
  }
  return rawUrl;
}

function prewarmCampaignBookingShortUrl(campaign, forceRender = true) {
  if (!campaign || campaign.campaignType === 'health_screening') return Promise.resolve('');
  if (!isCampaignBookingEnabled(campaign)) return Promise.resolve('');
  const cfg = getCampaignBookingConfig(campaign);
  if (cfg.customShortUrl && /^https?:\/\//i.test(cfg.customShortUrl)) return Promise.resolve(cfg.customShortUrl);
  const rawUrl = buildCampaignPromoBookingUrl(campaign);
  if (!rawUrl || typeof window === 'undefined' || typeof window.pmgShortenUrlsBatch !== 'function') {
    return Promise.resolve(rawUrl);
  }
  const cached = (typeof window.pmgGetCachedShortUrl === 'function') ? window.pmgGetCachedShortUrl(rawUrl) : rawUrl;
  if (cached && cached !== rawUrl) return Promise.resolve(cached);
  const alias = getCampaignBookingShortAlias(campaign);
  return window.pmgShortenUrlsBatch([rawUrl], {
    timeoutMs: 3500,
    aliases: { [rawUrl]: alias }
  }).then(map => {
    const shortUrl = (map && map[rawUrl]) || rawUrl;
    if (forceRender && shortUrl && shortUrl !== rawUrl) {
      renderPromoBookingConfigCard();
      renderPromoChatPreview();
    }
    return shortUrl;
  }).catch(() => rawUrl);
}

function buildBookingCtaBlock(langKey, bookingLink) {
  if (!bookingLink) return '';
  const fullBrand = getFullBranchBrandName();
  if (langKey === 'zh') {
    return `🛒 *在线预订 / 保留存货（${fullBrand}）：*\n👉 ${bookingLink}`;
  }
  if (langKey === 'en') {
    return `🛒 *Reserve / Book Promo Stock Online (${fullBrand}):*\n👉 ${bookingLink}`;
  }
  if (langKey === 'bilingual') {
    return `🛒 *Tempah Stok Online / 在线预订留货 (${fullBrand}):*\n👉 ${bookingLink}`;
  }
  return `🛒 *Tempah / Simpan Stok Online (${fullBrand}):*\n👉 ${bookingLink}`;
}

function ensurePromoMessageBrandAndBooking(rawMsg, ctx) {
  let msg = String(rawMsg || '').replace(/\uFFFD/g, '•').trim();
  if (!msg) return msg;
  const fullBrand = (ctx && ctx.fullBrand) || getFullBranchBrandName();
  const cleanBranch = (ctx && ctx.cleanBranch) || getCleanBranchShortName();
  const langKey = (ctx && ctx.langKey) || 'bm';
  const isHealthScreening = Boolean(ctx && ctx.isHealthScreening);
  const bookingEnabled = Boolean(ctx && ctx.bookingEnabled);
  const bookingLink = String((ctx && ctx.bookingLink) || '').trim();
  const rawBookingUrl = String((ctx && ctx.rawBookingUrl) || '').trim();

  // Deduplicate any accidental double "PMG Pharmacy PMG Pharmacy"
  msg = msg.replace(/PMG\s+Pharmacy\s+PMG\s+Pharmacy/gi, 'PMG Pharmacy');

  // 1. Mandatory Brand Guardrail: EVERY WhatsApp message MUST clearly mention PMG Pharmacy Kota Sentosa
  const hasBrandPrefix = /pmg\s+pharmacy/i.test(msg);
  const hasBranchName = msg.toLowerCase().includes(cleanBranch.toLowerCase());
  if (!hasBrandPrefix || !hasBranchName) {
    msg = `🏥 *${fullBrand}*\n\n${msg}`;
  }

  // 2. Mandatory Booking Link Guardrail (when booking enabled for product promo or health screening)
  if (bookingEnabled && bookingLink) {
    const alreadyHasLink = msg.includes(bookingLink) || (rawBookingUrl && msg.includes(rawBookingUrl));
    if (!alreadyHasLink) {
      const cta = isHealthScreening
        ? `📅 ${bookingLink}`
        : buildBookingCtaBlock(langKey, bookingLink);
      msg = `${msg}\n\n${cta}`;
    }
  }

  // Clean up excessive blank lines while preserving clean paragraph breaks
  msg = msg.replace(/\n{3,}/g, '\n\n').trim();
  return msg;
}

// Publish strictly NON-PII promo booking item catalog to PMG_PROMO_BOOKING_CATALOG_KS01
async function publishPromoBookingCatalogToCloud(silent = true) {
  if (typeof fetch !== 'function') return false;
  try {
    const campaignsPayload = {};
    (promoCampaigns || []).forEach(c => {
      if (!c || c.campaignType === 'health_screening') return;
      const cfg = getCampaignBookingConfig(c);
      if (!cfg.enabled) return;
      // STRICT PDPA: NEVER include c.customers or any customer PII!
      campaignsPayload[c.id] = {
        campaignId: c.id,
        slug: cfg.slug,
        campaignName: c.name || c.productName || '',
        promoPeriod: c.defaultPromoPeriod || '',
        promoPeriodEn: c.defaultPromoPeriodEn || c.defaultPromoPeriod || '',
        promoPeriodBm: c.defaultPromoPeriodBm || c.defaultPromoPeriod || '',
        promoPeriodZh: c.defaultPromoPeriodZh || c.defaultPromoPeriod || '',
        items: (cfg.items || []).filter(it => it && it.active !== false).map(it => ({
          itemCode: String(it.itemCode || '').trim(),
          itemName: String(it.itemName || '').trim(),
          packSize: String(it.packSize || '').trim(),
          promoPrice: Number(it.promoPrice) || 0,
          normalPrice: Number(it.normalPrice) || 0,
          active: true
        }))
      };
    });
    const catalogObj = {
      version: '1.0',
      branch: 'KS01',
      branchName: getFullBranchBrandName(),
      updatedAt: new Date().toISOString(),
      campaigns: campaignsPayload
    };
    const res = await fetch(PMG_PROMO_CLOUD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        branch: PROMO_BOOKING_CATALOG_VAULT_KEY,
        schedule: catalogObj,
        updatedBy: `PMG Promo Catalog (${promoComposerState.pharmacistName || 'Staff'})`
      }),
      redirect: 'follow'
    });
    if (!res || !res.ok) return false;
    if (!silent) showPromoToast('✅ Public promo booking catalog synced to Google Cloud!');
    return true;
  } catch (err) {
    console.warn('[PMG Promo Booking Catalog] Cloud push error:', err && err.message ? err.message : err);
    return false;
  }
}

function renderPromoBookingConfigCard() {
  if (typeof document === 'undefined' || !promoActiveCampaign) return;
  const card = document.getElementById('promoBookingConfigCard');
  if (!card) return;
  const isHealth = promoActiveCampaign.campaignType === 'health_screening';
  const enabledCb = document.getElementById('promoBookingEnabledCheckbox');
  const linkInput = document.getElementById('promoShortBookingLinkInput');
  const customInput = document.getElementById('promoCustomShortUrlInput');
  const testLinkBtn = document.getElementById('promoTestBookingPortalLink');
  const itemsListEl = document.getElementById('promoBookingItemsList');

  if (isHealth) {
    if (enabledCb) { enabledCb.checked = true; enabledCb.disabled = true; }
    const airUrl = getCampaignPromoBookingShortUrl(promoActiveCampaign);
    if (linkInput) linkInput.value = airUrl;
    if (testLinkBtn) testLinkBtn.href = airUrl;
    if (customInput) { customInput.value = ''; customInput.disabled = true; }
    if (itemsListEl) itemsListEl.innerHTML = '<div class="text-[11px] text-slate-500">Uses AirDoc Patient Health Screening Booking Portal.</div>';
    return;
  }

  const cfg = getCampaignBookingConfig(promoActiveCampaign);
  const shortUrl = getCampaignPromoBookingShortUrl(promoActiveCampaign);
  if (enabledCb) { enabledCb.disabled = false; enabledCb.checked = cfg.enabled; }
  if (linkInput) linkInput.value = shortUrl;
  if (testLinkBtn) testLinkBtn.href = buildCampaignPromoBookingUrl(promoActiveCampaign);
  if (customInput) {
    customInput.disabled = false;
    if (document.activeElement !== customInput) customInput.value = cfg.customShortUrl || '';
  }
  if (itemsListEl) {
    itemsListEl.innerHTML = (cfg.items || []).map((it, idx) => `
      <div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px]">
        <div class="min-w-0">
          <div class="font-bold text-slate-800 truncate">${escHtml(it.itemName)}</div>
          <div class="text-[10px] text-emerald-700 font-semibold">
            Promo RM ${Number(it.promoPrice || 0).toFixed(2)}${Number(it.normalPrice) > Number(it.promoPrice) ? ` <span class="line-through text-slate-400">RM ${Number(it.normalPrice).toFixed(2)}</span>` : ''}${it.packSize ? ` · ${escHtml(it.packSize)}` : ''}
          </div>
        </div>
        ${(cfg.items.length > 1) ? `<button type="button" onclick="removeBookableItemFromActiveCampaign(${idx})" class="text-rose-500 hover:text-rose-700 font-bold px-1.5 cursor-pointer" title="Remove item">&times;</button>` : ''}
      </div>
    `).join('');
  }
}

function toggleCampaignBookingEnabled(checked) {
  if (!promoActiveCampaign || promoActiveCampaign.campaignType === 'health_screening') return;
  const cfg = getCampaignBookingConfig(promoActiveCampaign);
  promoBookingConfigMap[promoActiveCampaign.id] = Object.assign({}, cfg, { enabled: Boolean(checked) });
  savePromoBookingConfig();
  renderPromoBookingConfigCard();
  renderPromoChatPreview();
  publishPromoBookingCatalogToCloud(true).catch(() => {});
}

function updateCampaignCustomShortUrl(val) {
  if (!promoActiveCampaign || promoActiveCampaign.campaignType === 'health_screening') return;
  const cfg = getCampaignBookingConfig(promoActiveCampaign);
  promoBookingConfigMap[promoActiveCampaign.id] = Object.assign({}, cfg, { customShortUrl: String(val || '').trim() });
  savePromoBookingConfig();
  renderPromoBookingConfigCard();
  renderPromoChatPreview();
}

async function shortenActiveCampaignBookingLinkNow() {
  if (!promoActiveCampaign) return;
  const shortUrl = await prewarmCampaignBookingShortUrl(promoActiveCampaign, true);
  renderPromoBookingConfigCard();
  renderPromoChatPreview();
  showPromoToast(`🔗 Short booking link ready: ${shortUrl}`);
}

function copyActiveCampaignBookingLink() {
  if (!promoActiveCampaign) return;
  const url = getCampaignPromoBookingShortUrl(promoActiveCampaign);
  if (!url) return;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).catch(() => {});
    }
  } catch (_) {}
  showPromoToast(`📋 Copied short booking link: ${url}`);
}

function addBookableItemToActiveCampaign() {
  if (!promoActiveCampaign || promoActiveCampaign.campaignType === 'health_screening') return;
  const nameEl = document.getElementById('promoNewBookItemName');
  const priceEl = document.getElementById('promoNewBookItemPrice');
  const normEl = document.getElementById('promoNewBookItemNormalPrice');
  const packEl = document.getElementById('promoNewBookItemPack');
  const itemName = (nameEl && nameEl.value || '').trim();
  const promoPrice = parseFloat(priceEl && priceEl.value || '0') || 0;
  const normalPrice = parseFloat(normEl && normEl.value || '0') || promoPrice;
  const packSize = (packEl && packEl.value || '').trim();
  if (!itemName) {
    showPromoToast('Please enter a promo item name to add.');
    return;
  }
  const cfg = getCampaignBookingConfig(promoActiveCampaign);
  const nextItems = (cfg.items || []).concat([{
    itemCode: 'ITEM-' + Date.now().toString(36).slice(-4).toUpperCase(),
    itemName,
    packSize,
    promoPrice,
    normalPrice,
    active: true
  }]);
  promoBookingConfigMap[promoActiveCampaign.id] = Object.assign({}, cfg, { items: nextItems });
  savePromoBookingConfig();
  if (nameEl) nameEl.value = '';
  if (priceEl) priceEl.value = '';
  if (normEl) normEl.value = '';
  if (packEl) packEl.value = '';
  renderPromoBookingConfigCard();
  publishPromoBookingCatalogToCloud(false).catch(() => {});
}

function removeBookableItemFromActiveCampaign(idx) {
  if (!promoActiveCampaign || promoActiveCampaign.campaignType === 'health_screening') return;
  const cfg = getCampaignBookingConfig(promoActiveCampaign);
  const nextItems = (cfg.items || []).filter((_, i) => i !== Number(idx));
  if (nextItems.length === 0) return;
  promoBookingConfigMap[promoActiveCampaign.id] = Object.assign({}, cfg, { items: nextItems });
  savePromoBookingConfig();
  renderPromoBookingConfigCard();
  publishPromoBookingCatalogToCloud(true).catch(() => {});
}

// ─── TEMPLATE & MESSAGE GENERATOR ─────────────────────────────────────────────
function getCustomerEffectiveLanguage(cust) {
  const campaignId = promoActiveCampaign ? promoActiveCampaign.id : '';
  const st = getCustomerSentStatus(campaignId, cust.id);
  if (st && st.langOverride) return st.langOverride;

  const mode = promoComposerState.language || 'auto';
  if (mode === 'auto') {
    return detectCustomerLanguagePreference(cust.name);
  }
  return mode;
}

function getCustomerClassifiedLanguage(cust) {
  const eff = getCustomerEffectiveLanguage(cust);
  if (eff === 'zh' || eff === 'bm') return eff;
  return detectCustomerLanguagePreference(cust && cust.name);
}

function getActivePromoTemplateText(targetLang) {
  const lang = targetLang || promoComposerState.language || 'auto';
  const campCustomTemplates = (promoActiveCampaign && promoActiveCampaign.customTemplates && typeof promoActiveCampaign.customTemplates === 'object')
    ? promoActiveCampaign.customTemplates
    : null;
  if (lang === 'custom') {
    return (promoComposerState.templates && promoComposerState.templates.custom) || promoComposerState.customText || (campCustomTemplates && campCustomTemplates.bilingual) || PROMO_DEFAULT_TEMPLATES.bm;
  }
  const fallbackLang = (promoActiveCampaign && promoActiveCampaign.defaultLanguage && promoActiveCampaign.defaultLanguage !== 'auto')
    ? promoActiveCampaign.defaultLanguage
    : 'bm';
  const effectiveLang = (lang === 'auto') ? fallbackLang : lang;
  if (promoComposerState.templates && promoComposerState.templates[effectiveLang] && promoComposerState.templates[effectiveLang].trim()) {
    return promoComposerState.templates[effectiveLang];
  }
  if (campCustomTemplates && campCustomTemplates[effectiveLang]) {
    return campCustomTemplates[effectiveLang];
  }
  return PROMO_DEFAULT_TEMPLATES[effectiveLang] || PROMO_DEFAULT_TEMPLATES.bm;
}

// ─── WHATSAPP ANTI-BAN DYNAMIC VARIATION ENGINE & SELF-OPT-OUT HELPERS ────────
function getPromoLocalDateStr(refDate = null) {
  const d = refDate instanceof Date ? refDate : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hashStringDeterministic(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0);
}

// Resolves spintax blocks {option A|option B|option C} deterministically without touching {name}/{product} placeholders
function resolvePromoSpintax(text, seed = 1) {
  if (!text || typeof text !== 'string') return '';
  let state = (Number(seed) || 1) >>> 0;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
  let out = text;
  let guard = 0;
  while (/\{[^{}]*\|[^{}]*\}/.test(out) && guard < 12) {
    guard++;
    out = out.replace(/\{([^{}]*\|[^{}]*)\}/g, (_, group) => {
      const opts = group.split('|');
      const idx = nextRand() % opts.length;
      return opts[idx];
    });
  }
  return out;
}

function getTimeOfDayGreeting(lang, refDate = null) {
  const d = refDate instanceof Date ? refDate : new Date();
  const hr = d.getHours();
  if (lang === 'zh') {
    if (hr < 12) return '{早安|早上好|您好}';
    if (hr < 18) return '{午安|下午好|您好}';
    return '{晚上好|您好}';
  }
  if (lang === 'en') {
    if (hr < 12) return '{Good morning|Hi|Hello}';
    if (hr < 18) return '{Good afternoon|Hi|Hello}';
    return '{Good evening|Hi|Hello}';
  }
  if (lang === 'bilingual') {
    if (hr < 12) return '{Selamat pagi / 早安|Hi / 您好}';
    if (hr < 18) return '{Selamat petang / 午安|Hi / 您好}';
    return '{Selamat malam / 晚上好|Hi / 您好}';
  }
  // Default BM
  if (hr < 12) return '{Selamat pagi|Salam sejahtera|Hi}';
  if (hr < 15) return '{Selamat tengah hari|Salam sejahtera|Hi}';
  if (hr < 19) return '{Selamat petang|Salam sejahtera|Hi}';
  return '{Selamat malam|Salam sejahtera|Hi}';
}

function getCustomerHistoryContext(customer, lang) {
  const qty = Number(customer && customer.totalQty) || 0;
  const rawLast = customer && customer.lastDate ? String(customer.lastDate).slice(0, 10) : '';
  const hasRealDate = Boolean(rawLast && rawLast !== 'Sebelum ini' && rawLast !== 'N/A');

  if (lang === 'zh') {
    if (qty >= 2) {
      return hasRealDate
        ? `{感谢您一直支持我们（上次购买：${rawLast}），想第一时间通知您|知道您平时有在喝这款（上次：${rawLast}），特地发信息提醒您}`
        : '{知道您之前在我们店常买这款，特地第一时间通知您|感谢您一直以来对我们的支持，特地发个信息告诉您}';
    }
    return hasRealDate
      ? `{记得您之前在 ${rawLast} 买过这款，想顺便告诉您一声|您之前在我们店买过这款（${rawLast}），特地和您分享这个好消息}`
      : '{记得您之前有关注或买过这款，想顺便和您分享一下|特地发信息通知您一个好消息}';
  }
  if (lang === 'en') {
    if (qty >= 2) {
      return hasRealDate
        ? `{Since you are one of our regular customers (last visit: ${rawLast}), we wanted to let you know first|Thank you for your continued support since ${rawLast} — sharing a quick heads-up}`
        : '{As one of our regular customers at PMG, we wanted to give you an early heads-up|Thank you for supporting us — just sharing a quick update}';
    }
    return hasRealDate
      ? `{Since you picked this up with us on ${rawLast}, thought we would share a quick update|Just a friendly note since you tried this with us on ${rawLast}}`
      : '{Just dropping a quick friendly note from our pharmacy team|Wanted to share a quick member update with you}';
  }
  if (lang === 'bilingual') {
    return qty >= 2
      ? '{Terima kasih kerana sentiasa menyokong kami / 感谢您一直以来的支持|Makluman awal untuk pelanggan setia kami / 忠实顾客优先通知}'
      : '{Sekadar berkongsi makluman ringkas / 顺便通知您一声|Ingin berkongsi berita baik untuk anda / 特地和您分享一个好消息}';
  }
  // BM
  if (qty >= 2) {
    return hasRealDate
      ? `{Terima kasih kerana selalu sokong kami (pembelian terakhir: ${rawLast}), kami ingin maklumkan awal kepada anda|Memandangkan anda pelanggan setia kami (${rawLast}), kami kongsi info awal ini untuk anda}`
      : '{Terima kasih kerana sentiasa menyokong farmasi kami — kami ingin kongsi info awal untuk anda|Sebagai pelanggan tetap kami, kami ingin maklumkan lebih awal kepada anda}';
  }
  return hasRealDate
    ? `{Memandangkan anda pernah mendapatkan produk ini di kedai kami (${rawLast}), kami ingin kongsikan berita baik ini|Sekadar berkongsi makluman ringkas kerana anda pernah membeli produk ini pada ${rawLast}}`
    : '{Sekadar berkongsi makluman ringkas daripada pasukan farmasi kami|Ingin maklumkan sedikit berita baik untuk anda}';
}

function normalizeOptOutPhone(rawPhone) {
  const clean = cleanPhoneForWhatsApp(rawPhone);
  return clean || String(rawPhone || '').replace(/\D/g, '');
}

function maskPhoneDisplay(rawPhone) {
  const digits = normalizeOptOutPhone(rawPhone);
  if (!digits || digits.length < 7) return '***';
  const local = digits.startsWith('60') ? ('0' + digits.slice(2)) : digits;
  return `${local.slice(0, 3)}-***-${local.slice(-4)}`;
}

function encodeOptOutToken(rawPhone) {
  const clean = normalizeOptOutPhone(rawPhone);
  if (!clean) return '';
  try {
    const b64 = (typeof btoa === 'function')
      ? btoa(clean)
      : Buffer.from(clean, 'utf8').toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (_) {
    return clean;
  }
}

function decodeOptOutToken(token) {
  const raw = String(token || '').trim();
  if (!raw) return '';
  if (/^\d{9,15}$/.test(raw)) return normalizeOptOutPhone(raw);
  try {
    let b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const decoded = (typeof atob === 'function')
      ? atob(b64)
      : Buffer.from(b64, 'base64').toString('utf8');
    return normalizeOptOutPhone(decoded);
  } catch (_) {
    return normalizeOptOutPhone(raw);
  }
}

function buildCustomerOptOutUrl(customer) {
  const token = encodeOptOutToken(customer && customer.phone);
  if (!token) return '';
  let baseUrl = 'https://williamchai1.github.io/Pharmacy-Branch-Management-Hub/promo/';
  try {
    if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.origin) && !/localhost|127\.0\.0\.1|pmg-hub\.local/i.test(window.location.hostname || '')) {
      const pathStr = window.location.pathname || '';
      if (pathStr.includes('/promo')) {
        baseUrl = window.location.origin + pathStr.replace(/\/promo\/?.*$/, '/promo/');
      } else {
        baseUrl = window.location.origin + pathStr.replace(/\/[^/]*$/, '/promo/');
      }
    }
  } catch (_) {}
  return `${baseUrl}?u=${token}`;
}

function getCustomerOptOutShortUrl(customer) {
  const rawUrl = buildCustomerOptOutUrl(customer);
  if (!rawUrl) return '';
  if (typeof window !== 'undefined' && typeof window.pmgGetCachedShortUrl === 'function') {
    return window.pmgGetCachedShortUrl(rawUrl) || rawUrl;
  }
  return rawUrl;
}

function prewarmUpcomingOptOutShortUrls(limit = 6) {
  if (typeof window === 'undefined' || typeof window.pmgPrewarmShortUrls !== 'function') return;
  if (!promoAntiBanConfig || promoAntiBanConfig.optOutFooterMode !== 'link') return;
  if (!promoActiveCampaign || !Array.isArray(promoActiveCampaign.customers)) return;

  const campaignId = promoActiveCampaign.id;
  const pending = promoActiveCampaign.customers.filter(c => {
    const st = getCustomerSentStatus(campaignId, c.id);
    const val = validatePhoneNumber(c.phone);
    return (!st || !st.sent) && val.valid && !isCustomerOptedOut(c);
  }).slice(0, limit);

  const urls = pending.map(c => buildCustomerOptOutUrl(c)).filter(Boolean);
  if (urls.length > 0) {
    window.pmgPrewarmShortUrls(urls);
  }
}

function getCustomerOptOutFooter(customer, effLang) {
  const mode = (promoAntiBanConfig && promoAntiBanConfig.optOutFooterMode) || 'link';
  if (mode === 'off') return '';

  if (mode === 'link') {
    const shortOrRawUrl = getCustomerOptOutShortUrl(customer);
    if (shortOrRawUrl) {
      if (effLang === 'zh') {
        return `\n\n_如不想再收到促销通知，点此一键退订：_ ${shortOrRawUrl}`;
      }
      if (effLang === 'en') {
        return `\n\n_Prefer not to receive promo updates? 1-tap opt-out:_ ${shortOrRawUrl}`;
      }
      if (effLang === 'bilingual') {
        return `\n\n_Berhenti terima promosi / 一键退订促销通知:_ ${shortOrRawUrl}`;
      }
      return `\n\n_Tidak mahu terima info promosi lagi? Klik sini untuk berhenti:_ ${shortOrRawUrl}`;
    }
  }

  // Fallback or explicit 'text' mode (zero links)
  if (effLang === 'zh') {
    return '\n\n_如不想再收到优惠通知，随时回复 STOP 即可。_';
  }
  if (effLang === 'en') {
    return '\n\n_Reply STOP anytime if you prefer not to receive promo updates._';
  }
  if (effLang === 'bilingual') {
    return '\n\n_Balas STOP jika tidak mahu terima promosi / 如不想收到促销通知请回复 STOP。_';
  }
  return '\n\n_Jika tidak mahu terima info promosi lagi, balas STOP ya._';
}

const PROMO_STYLE_LABELS = [
  'Friendly Personal Check-In',
  'Short & Direct Heads-Up',
  'Pharmacist Care Update',
  'Loyalty Appreciation Note',
  'Quick Stock Reservation Check',
  'Warm Reminder Before Promo Day',
  'Morning Counter Greeting',
  'Concise Member Privilege Note'
];

// 8 structurally distinct conversational pharmacy styles per language (all cleanly spaced with blank lines!)
const PROMO_DYNAMIC_STYLES = {
  bm: [
    // Style 0: Friendly Personal Check-In
    `{greeting} {name}, {kami dari|ini daripada} PMG Pharmacy {branch}.

{history_note} — *{product}* kini ada {tawaran ahli|harga istimewa} untuk pelanggan kami:

{offer_details}

📅 *Tarikh:*
{promo_period}

📍 PMG Pharmacy {branch}
{contact}

{booking_cta}

{Kalau anda mahu kami simpankan stok dulu|Jika berminat untuk tempah atau simpan stok awal}, {boleh klik pautan tempahan di atas atau balas mesej ini ya|tempah di link atas atau balas YA sahaja di sini ya}. {Terima kasih & semoga sihat selalu!|Jaga kesihatan sentiasa!}`,

    // Style 1: Short & Direct Heads-Up
    `{greeting} {name} 👋

{Sekadar berkongsi info ringkas|Ingin beritahu berita baik} daripada PMG Pharmacy {branch}. Untuk *{product}*, ada {harga khas|tawaran menarik} pada *{promo_period}*:

{offer_details}

{Boleh terus datang ke|Singgah sahaja di} PMG Pharmacy {branch}, atau hubungi kami di:
{contact}

{booking_cta}

{Nak kami asingkan stok siap-siap untuk anda?|Perlu kami simpankan dulu sebelum habis stok?} {Tempah terus di pautan atas atau balas mesej ini ya!|Boleh klik pautan tempahan atau reply di sini ya.}`,

    // Style 2: Pharmacist Care Update
    `{greeting} {name}, {ini mesej ringkas daripada pasukan Farmasis William|salam daripada pasukan farmasi kami} di PMG Pharmacy {branch}.

{history_note}. Kami ingin maklumkan *{product}* ada {tawaran istimewa|promo ahli} tidak lama lagi:

*Butiran Tawaran:*
{offer_details}

*Tempoh:*
{promo_period}

📍 PMG Pharmacy {branch}
{Jika anda ingin membuat pertanyaan atau simpan stok|Kalau mahu kami tolong simpankan stok untuk anda}, boleh tempah online atau hubungi:
{contact}

{booking_cta}

{Semoga anda sekeluarga sentiasa sihat dan ceria!|Terima kasih atas sokongan anda selama ini!} — PMG Pharmacy {branch}`,

    // Style 3: Loyalty Appreciation Note
    `{greeting} {name}, salam mesra daripada PMG Pharmacy {branch}! {Apa khabar?|Harap anda sihat hari ini.}

{history_note}. Sebagai tanda penghargaan daripada PMG Pharmacy {branch}, ada {tawaran khas|keistimewaan ahli} untuk *{product}*:

{offer_details}

🗓️ *Sah pada:*
{promo_period}

📍 *Cawangan:* PMG Pharmacy {branch}
{contact}

{booking_cta}

{Stok agak terhad kali ini — tempah di pautan atas atau balas mesej ini jika anda ingin kami reserve dulu ya.|Kalau nak kami ketepikan stok untuk pickup atau penghantaran, boleh tempah melalui link atas atau terus reply ya.}`,

    // Style 4: Quick Stock Reservation Check
    `{greeting} {name}, {salam mesra|hello} dari PMG Pharmacy {branch}.

{Kami cuma nak semak jika anda perlukan restock|Sekadar mengingatkan jika anda bercadang menambah stok} *{product}* — ada {tawaran khas|promosi ahli} pada *{promo_period}*:

{offer_details}

📍 *PMG Pharmacy {branch} — Hubungi / Tempahan:*
{contact}

{booking_cta}

{Jika mahu kami simpankan stok supaya tidak kehabisan, tempah di link atas atau balas YA sahaja di WhatsApp ini ya.|Boleh tempah online di atas atau balas mesej ini bila-bila masa ya.} {Terima kasih!|Semoga hari anda indah!}`,

    // Style 5: Warm Reminder Before Promo Day
    `{greeting} {name}, salam daripada PMG Pharmacy {branch} — {harap hari anda berjalan lancar|semoga sentiasa sihat dan ceria} 🌿

{Kami dari kaunter|Pasukan} PMG Pharmacy {branch} ingin beri {peringatan awal|makluman awal} untuk *{product}* sempena *{promo_period}*:

{offer_details}

{Boleh walk-in terus ke|Jumpa kami di} PMG Pharmacy {branch} atau WhatsApp kami:
{contact}

{booking_cta}

{Kalau takut terlepas atau habis stok, klik link tempahan di atas atau balas sahaja mesej ini untuk kami asingkan ya.|Ada sebarang soalan tentang produk atau harga? Balas di sini sahaja ya!}`,

    // Style 6: Morning Counter Greeting
    `{greeting} {name}, salam dari kaunter PMG Pharmacy {branch} 😊

{Dari pasukan|Salam mesra daripada} PMG Pharmacy {branch}, {kami ingin kongsikan berita baik|ada tawaran istimewa yang rugi kalau terlepas}. {history_note} — khas untuk *{product}*:

✨ *Maklumat Promosi:*
{offer_details}

📅 *Hari Promosi:*
{promo_period}

📍 PMG Pharmacy {branch}
{Sebarang tempahan awal atau pertanyaan boleh hubungi:|Hubungi kami di:}
{contact}

{booking_cta}

{Berapa kotak anda nak kami simpankan dulu? Boleh tempah di pautan atas ya!|Berminat untuk kami reserve stok awal sebelum hari promosi?}`,

    // Style 7: Concise Member Privilege Note
    `{greeting} {name}, {ini info ahli khas|perkongsian istimewa} daripada PMG Pharmacy {branch}.

Untuk *{product}* (*{promo_period}*):

{offer_details}

📍 *PMG Pharmacy {branch}*
{contact}

{booking_cta}

{Stok terhad — siapa cepat dia dapat. Tempah online di pautan atas atau balas mesej ini jika anda perlukan bantuan simpan stok ya!|Jika anda merancang untuk singgah atau nak penghantaran, boleh tempah awal di pautan atas atau beritahu kami di sini ya. Terima kasih!}`
  ],

  zh: [
    // Style 0: Friendly Personal Check-In
    `{greeting} {name}，这里是 PMG Pharmacy {branch}（PMG 药剂行）。

{history_note}，*{product}* 即将推出{会员特惠|回馈优惠}：

{offer_details}

📅 *优惠日期：*
{promo_period}

📍 PMG Pharmacy {branch}
{contact}

{booking_cta}

{如果需要我们提前帮您留货|想先预留存货的话}，{点击上方链接在线预留或直接回复这个信息就可以了|点链接预订或回复“要”就能帮您先留着}。{祝您和家人身体健康！|谢谢您一直以来的支持！}`,

    // Style 1: Short & Direct Heads-Up
    `{greeting} {name} 👋

PMG Pharmacy {branch} {简单通知您一声|发个短讯告诉您}：*{product}* 在 *{promo_period}* 有{特别优惠|会员好康}：

{offer_details}

欢迎到 PMG Pharmacy {branch} 门店，或直接联系我们：
{contact}

{booking_cta}

{需要帮您先保留几份吗？|要不要提前帮您留货，免得卖完？}{点上方链接预留或随时回复我们就可以哦！|直接在线留货或回复这里就行。}`,

    // Style 2: Pharmacist Care Update
    `{greeting} {name}，这里是 PMG Pharmacy {branch} {William 药剂师团队|药剂行团队}。

{history_note} — *{product}* 近期有{会员特价|限时优惠}：

*优惠内容：*
{offer_details}

*活动日期：*
{promo_period}

📍 PMG Pharmacy {branch}
{如果家里快喝完了，或想先留货/安排送货|如需预留存货或有任何健康疑问}，欢迎在线预订或联系：
{contact}

{booking_cta}

{祝您平安健康，事事顺心！|感谢您一直以来的信任！} — PMG Pharmacy {branch}`,

    // Style 3: Loyalty Appreciation Note
    `{greeting} {name}，这里是 PMG Pharmacy {branch}！{最近还好吗？|祝您今天愉快。}

{history_note}。为了回馈 PMG Pharmacy {branch} 的顾客，*{product}* 特别推出以下优惠：

{offer_details}

🗓️ *优惠时间：*
{promo_period}

📍 *门店：* PMG Pharmacy {branch}
{contact}

{booking_cta}

{这次优惠名额和存货有限，有需要的话点击上方链接预留或回复一下，我们先帮您留着哦。|如果需要预留或送货上门，点击链接留货或直接回复信息通知我们即可。}`,

    // Style 4: Quick Stock Reservation Check
    `{greeting} {name}，PMG Pharmacy {branch} {向您问好|问候您}。

{想先问一下您近期需不需要补货|顺便提醒您如果想补货} *{product}*，*{promo_period}* 正好有{会员特惠|优惠活动}：

{offer_details}

📍 *PMG Pharmacy {branch} 预留 / 咨询联系：*
{contact}

{booking_cta}

{怕当天卖完的话，点上方链接就能在线留货，或回复我们也行哦。|有需要随时点击上方链接预订或回复这个 WhatsApp，谢谢您！}`,

    // Style 5: Warm Reminder Before Promo Day
    `{greeting} {name}，PMG Pharmacy {branch} 问候您 — {希望您最近一切安好|祝您和家人天天开心} 🌿

PMG Pharmacy {branch} 提前提醒您，*{promo_period}* 将有 *{product}* 的{专属特惠|特别优惠}：

{offer_details}

欢迎当天亲临 PMG Pharmacy {branch}，或直接联系：
{contact}

{booking_cta}

{怕错过或担心现场卖完的话，点击上方链接在线预留或直接回复告诉我们想留几盒就可以哦！|想先了解更多详情或预留存货，欢迎点击上方链接或随时回复我们。}`,

    // Style 6: Morning Counter Greeting
    `{greeting} {name}，PMG Pharmacy {branch} 柜台向您问好 😊

这里是我们 PMG Pharmacy {branch} 柜台发来的{贴心提醒|好消息通知}。{history_note}，趁着这次 *{product}* 有活动，赶快通知您：

✨ *特惠详情：*
{offer_details}

📅 *活动日期：*
{promo_period}

📍 PMG Pharmacy {branch}
*联系我们：*
{contact}

{booking_cta}

{需要我们提前帮您留几盒吗？点上方链接预订或回复数量就行，谢谢您的支持！|如果想安排当天自取或送货，点链接留货或随时在这里回复我们哦！}`,

    // Style 7: Concise Member Privilege Note
    `{greeting} {name}，跟您分享一个来自 PMG Pharmacy {branch} 的{会员专属消息|限时好康}：

*{product}*（*{promo_period}*）

{offer_details}

📍 *PMG Pharmacy {branch}*
{contact}

{booking_cta}

{存货有限，售完即止。有需要先留货的话，点击上方链接在线预留或直接回复这个 WhatsApp 通知我们即可！|有任何疑问欢迎直接回复咨询，祝您身体健康！}`
  ],

  en: [
    // Style 0: Friendly Personal Check-In
    `{greeting} {name}, this is the team from PMG Pharmacy {branch}.

{history_note} — *{product}* has an upcoming {member offer|special deal}:

{offer_details}

📅 *Date:*
{promo_period}

📍 PMG Pharmacy {branch}
{contact}

{booking_cta}

{Would you like us to set stock aside for you? Tap the booking link above or reply here!|Tap the booking link above or reply YES if you'd like us to reserve stock before it runs out.} {Wishing you great health!|Thank you for your support!}`,

    // Style 1: Short & Direct Heads-Up
    `{greeting} {name} 👋

Quick {heads-up|update} from PMG Pharmacy {branch}: *{product}* will be on {special member offer|promo} on *{promo_period}*:

{offer_details}

Drop by PMG Pharmacy {branch} or reach us here:
{contact}

{booking_cta}

{Reserve online using the link above or let us know if you'd like us to hold stock for you!|Feel free to book via the link above or reply here to reserve ahead.}`,

    // Style 2: Pharmacist Care Update
    `{greeting} {name}, {warm regards|greetings} from Pharmacist William & the team at PMG Pharmacy {branch}.

{history_note}. Just letting you know *{product}* has a {special member perk|special promo} coming up:

*Offer Details:*
{offer_details}

*Validity:*
{promo_period}

📍 PMG Pharmacy {branch}
{If you're running low or would like us to reserve stock or arrange delivery|Just reserve online or reply directly here if you'd like us to keep stock ready for you}:
{contact}

{booking_cta}

{Stay healthy and well!|Thank you for trusting us always!} — PMG Pharmacy {branch}`,

    // Style 3: Loyalty Appreciation Note
    `{greeting} {name}, greetings from PMG Pharmacy {branch}! {Hope you're doing well today.|Hope everything is going smoothly for you.}

{history_note}. As a thank-you from PMG Pharmacy {branch}, here is our upcoming offer for *{product}*:

{offer_details}

🗓️ *Valid on:*
{promo_period}

📍 *Outlet:* PMG Pharmacy {branch}
{contact}

{booking_cta}

{Stocks are limited this round — tap the booking link above or reply if you'd like us to reserve yours.|Book via the link above or reply anytime for pickup reservation or delivery.}`,

    // Style 4: Quick Stock Reservation Check
    `{greeting} {name}, checking in from PMG Pharmacy {branch}.

{In case you're planning to restock|Just checking if you need to restock} *{product}*, there is a {member special|great offer} on *{promo_period}*:

{offer_details}

📍 *PMG Pharmacy {branch} — Contact / Reservations:*
{contact}

{booking_cta}

{Tap the booking link above or reply YES here if you'd like us to keep stock aside for you.|Book online above or reply anytime if we can help reserve this for you — thank you!}`
  ],

  bilingual: [
    `{greeting} {name}, dari PMG Pharmacy {branch}（PMG 药剂行）.

{history_note} — *{product}*:

{offer_details}

📅 *Tarikh / 优惠日期:*
{promo_period}

📍 PMG Pharmacy {branch}
{contact}

{booking_cta}

{Tempah di pautan atas atau balas mesej ini jika nak simpan stok dulu / 点击上方链接预订或直接回复此信息留货哦！|Klik link atas atau reply YA untuk tempahan awal / 点链接或回复“要”即可帮您先留货！}`,

    `{greeting} {name} 👋

Makluman ringkas dari PMG Pharmacy {branch} / 来自 PMG Pharmacy {branch} 的简短通知：*{product}* ({promo_period}):

{offer_details}

📍 *PMG Pharmacy {branch} — Hubungi / 联系我们:*
{contact}

{booking_cta}

{Ingin kami simpan stok untuk anda? / 需要帮您先预留存货吗？} {Tempah di link atas atau balas di sini ya / 点击链接或直接回复即可，谢谢！}`,

    `{greeting} {name}, salam daripada pasukan Farmasis William di PMG Pharmacy {branch}（PMG Pharmacy {branch} William 药剂师团队）.

{history_note} — *{product}*:

{offer_details}

🗓️ *Tempoh / 日期:*
{promo_period}

📍 PMG Pharmacy {branch}
{contact}

{booking_cta}

{Semoga sihat selalu! Tempah di link atas atau balas mesej ini / 祝您身体健康，点击上方链接预订或直接回复留货！}`
  ]
};

function getCustomerVariantIndex(customer, campaignId, poolLength) {
  if (!poolLength || poolLength <= 1) return 0;
  const cid = (customer && (customer.id || customer.phone || customer.name)) || 'guest';
  const offset = Number(promoCustomerVariantOffset[cid]) || 0;
  const baseHash = hashStringDeterministic(`${campaignId || 'promo'}::${cid}`);
  return (baseHash + offset) % poolLength;
}

function getCampaignAiVariations(campaignId, langKey) {
  if (!promoAntiBanConfig) return null;
  const byCamp = promoAntiBanConfig.aiVariationsByCampaign && typeof promoAntiBanConfig.aiVariationsByCampaign === 'object'
    ? promoAntiBanConfig.aiVariationsByCampaign
    : null;
  if (campaignId && byCamp && byCamp[campaignId] && Array.isArray(byCamp[campaignId][langKey]) && byCamp[campaignId][langKey].length > 0) {
    return byCamp[campaignId][langKey];
  }
  // Legacy fallback only when aiVariationsCampaignId matches or was never scoped
  const scopedId = promoAntiBanConfig.aiVariationsCampaignId || '';
  if (!scopedId || scopedId === campaignId) {
    const legacy = promoAntiBanConfig.aiVariations && Array.isArray(promoAntiBanConfig.aiVariations[langKey]) && promoAntiBanConfig.aiVariations[langKey].length > 0
      ? promoAntiBanConfig.aiVariations[langKey]
      : null;
    if (legacy) return legacy;
  }
  return null;
}

function getActiveDynamicStyleInfo(customer) {
  if (!customer || !promoActiveCampaign) return { enabled: false, index: 0, total: 1, label: 'Standard Template' };
  const rewriteKey = `${promoActiveCampaign.id || ''}::${customer.id || ''}`;
  if (promoCustomerAiRewriteMap && promoCustomerAiRewriteMap[rewriteKey]) {
    return { enabled: true, isAi: true, isSingleRewrite: true, index: 0, total: 1, label: '✨ Custom AI Rewrite (1-to-1)' };
  }
  if (!promoAntiBanConfig || !promoAntiBanConfig.enabled) {
    return { enabled: false, index: 0, total: 1, label: 'Classic Template' };
  }
  const effLang = getCustomerEffectiveLanguage(customer);
  const langKey = (effLang === 'zh' || effLang === 'en' || effLang === 'bilingual') ? effLang : 'bm';
  const campDynamicPool = (promoActiveCampaign.customDynamicStyles && Array.isArray(promoActiveCampaign.customDynamicStyles[langKey]) && promoActiveCampaign.customDynamicStyles[langKey].length > 0)
    ? promoActiveCampaign.customDynamicStyles[langKey]
    : null;
  if (campDynamicPool) {
    const idx = getCustomerVariantIndex(customer, promoActiveCampaign.id, campDynamicPool.length);
    return { enabled: true, isAi: false, index: idx, total: campDynamicPool.length, label: `🎲 Screening Style ${idx + 1}/${campDynamicPool.length}` };
  }
  const aiList = getCampaignAiVariations(promoActiveCampaign.id, langKey);
  if (aiList) {
    const idx = getCustomerVariantIndex(customer, promoActiveCampaign.id, aiList.length);
    return { enabled: true, isAi: true, index: idx, total: aiList.length, label: `✨ AI Variation ${idx + 1}/${aiList.length}` };
  }
  const pool = PROMO_DYNAMIC_STYLES[langKey] || PROMO_DYNAMIC_STYLES.bm;
  const idx = getCustomerVariantIndex(customer, promoActiveCampaign.id, pool.length);
  const styleName = PROMO_STYLE_LABELS[idx] || `Style ${idx + 1}`;
  return { enabled: true, isAi: false, index: idx, total: pool.length, label: `🎲 Style ${idx + 1}/${pool.length}: ${styleName}` };
}

function shuffleCustomerPromoVariation(customerId) {
  const targetId = customerId || promoPreviewCustomerId || (promoActiveCampaign && promoActiveCampaign.customers && promoActiveCampaign.customers[0] && promoActiveCampaign.customers[0].id) || 'SAMPLE_PREVIEW';
  if (!targetId) return;
  const rewriteKey = `${(promoActiveCampaign && promoActiveCampaign.id) || ''}::${targetId}`;
  if (promoCustomerAiRewriteMap && promoCustomerAiRewriteMap[rewriteKey]) {
    delete promoCustomerAiRewriteMap[rewriteKey];
  }
  promoCustomerVariantOffset[targetId] = (Number(promoCustomerVariantOffset[targetId]) || 0) + 1;
  promoPreviewCustomerId = targetId;
  renderPromoChatPreview();
  const cust = (promoActiveCampaign && (promoActiveCampaign.customers || []).find(c => c.id === targetId)) || { id: targetId, name: 'Sample Customer', phone: '60123456789' };
  if (cust) {
    const info = getActiveDynamicStyleInfo(cust);
    showPromoToast(`Switched preview for ${formatTitleCase(cust.name)} → ${info.label}`);
  }
}
window.shuffleCustomerPromoVariation = shuffleCustomerPromoVariation;

function generatePersonalizedMessage(customer, options = {}) {
  if (!customer || !promoActiveCampaign) return '';

  const effLang = getCustomerEffectiveLanguage(customer);
  const langKey = (effLang === 'zh' || effLang === 'en' || effLang === 'bilingual') ? effLang : 'bm';

  const cleanBranch = getCleanBranchShortName();
  const fullBrand = getFullBranchBrandName();
  const isHealthScreening = Boolean(promoActiveCampaign && promoActiveCampaign.campaignType === 'health_screening');
  const bookingEnabled = isHealthScreening || isCampaignBookingEnabled(promoActiveCampaign);
  const rawBookingUrl = bookingEnabled ? buildCampaignPromoBookingUrl(promoActiveCampaign) : '';
  const bookingLink = bookingEnabled ? getCampaignPromoBookingShortUrl(promoActiveCampaign) : '';
  const bookingCta = (bookingEnabled && bookingLink && !isHealthScreening) ? buildBookingCtaBlock(langKey, bookingLink) : '';

  // Return bespoke per-customer AI rewrite if available (unless forceClassic / ignoreSingleRewrite)
  const rewriteKey = `${promoActiveCampaign.id || ''}::${customer.id || ''}`;
  if (!options.forceClassic && !options.ignoreSingleRewrite && promoCustomerAiRewriteMap && promoCustomerAiRewriteMap[rewriteKey]) {
    let customAiMsg = ensurePromoMessageBrandAndBooking(promoCustomerAiRewriteMap[rewriteKey], {
      langKey, fullBrand, cleanBranch, bookingEnabled, bookingLink, rawBookingUrl, isHealthScreening
    });
    if (!options.omitOptOutFooter) {
      customAiMsg += getCustomerOptOutFooter(customer, langKey);
    }
    return customAiMsg;
  }

  const useDynamic = options.forceClassic ? false : Boolean(promoAntiBanConfig && promoAntiBanConfig.enabled);

  const campCustomTemplates = (promoActiveCampaign.customTemplates && typeof promoActiveCampaign.customTemplates === 'object')
    ? promoActiveCampaign.customTemplates
    : null;
  const campDynamicPool = (promoActiveCampaign.customDynamicStyles && Array.isArray(promoActiveCampaign.customDynamicStyles[langKey]) && promoActiveCampaign.customDynamicStyles[langKey].length > 0)
    ? promoActiveCampaign.customDynamicStyles[langKey]
    : null;

  let template = '';
  const userEditedCustom = promoComposerState.language === 'custom';
  const savedTemplateForLang = promoComposerState.templates && promoComposerState.templates[langKey]
    ? promoComposerState.templates[langKey].trim()
    : '';
  const defaultTemplateForLang = ((campCustomTemplates && campCustomTemplates[langKey]) || PROMO_DEFAULT_TEMPLATES[langKey] || PROMO_DEFAULT_TEMPLATES.bm).trim();
  const userCustomizedDefaultText = Boolean(savedTemplateForLang && savedTemplateForLang !== defaultTemplateForLang);

  if (useDynamic && !userEditedCustom && !userCustomizedDefaultText) {
    if (campDynamicPool) {
      const idx = getCustomerVariantIndex(customer, promoActiveCampaign.id, campDynamicPool.length);
      template = campDynamicPool[idx];
    } else {
      // Use campaign-scoped AI-rewritten variations if generated for this campaign & language, otherwise 8 distinct conversational pharmacy styles
      const aiPool = getCampaignAiVariations(promoActiveCampaign.id, langKey);
      const pool = aiPool || PROMO_DYNAMIC_STYLES[langKey] || PROMO_DYNAMIC_STYLES.bm;
      const idx = getCustomerVariantIndex(customer, promoActiveCampaign.id, pool.length);
      template = pool[idx];
    }
  } else if (userEditedCustom) {
    template = (promoComposerState.templates && promoComposerState.templates.custom) || promoComposerState.customText || defaultTemplateForLang;
  } else if (promoComposerState.language === 'auto') {
    if (savedTemplateForLang) {
      template = promoComposerState.templates[langKey];
    } else {
      template = defaultTemplateForLang;
    }
  } else {
    if (savedTemplateForLang) {
      template = promoComposerState.templates[langKey];
    } else {
      template = (campCustomTemplates && campCustomTemplates[langKey]) || PROMO_DEFAULT_TEMPLATES[langKey] || PROMO_DEFAULT_TEMPLATES.bm;
    }
  }

  const rawName = customer.name || 'Pelanggan Dihormati / 尊敬的顾客';
  const name = promoComposerState.nameFormat === 'upper' ? rawName.toUpperCase() : formatTitleCase(rawName);
  const product = promoActiveCampaign.productName || 'NUTRIBRIDGE NUTRI ALPHA 800GM';

  // Offer details resolution based on customer language
  let offerDetails = promoComposerState.offerDetails;
  if (effLang === 'zh') {
    offerDetails = promoComposerState.offerDetailsZh || promoComposerState.offerDetails || '';
  } else if (effLang === 'bm') {
    offerDetails = promoComposerState.offerDetailsBm || promoComposerState.offerDetails || '';
  } else if (effLang === 'en') {
    offerDetails = promoComposerState.offerDetailsEn || promoComposerState.offerDetails || '';
  }

  let promoPeriod = promoComposerState.promoPeriod || 'Sementara Stok Masih Ada / 存货有限，售完即止';
  if (promoActiveCampaign && promoPeriod === promoActiveCampaign.defaultPromoPeriod) {
    if (effLang === 'zh' && promoActiveCampaign.defaultPromoPeriodZh) {
      promoPeriod = promoActiveCampaign.defaultPromoPeriodZh;
    } else if (effLang === 'bm' && promoActiveCampaign.defaultPromoPeriodBm) {
      promoPeriod = promoActiveCampaign.defaultPromoPeriodBm;
    } else if (effLang === 'en' && promoActiveCampaign.defaultPromoPeriodEn) {
      promoPeriod = promoActiveCampaign.defaultPromoPeriodEn;
    } else if (effLang === 'bilingual' && promoActiveCampaign.defaultPromoPeriodBm && promoActiveCampaign.defaultPromoPeriodZh) {
      promoPeriod = `${promoActiveCampaign.defaultPromoPeriodBm}\n${promoActiveCampaign.defaultPromoPeriodZh}`;
    }
  }
  const branch = cleanBranch;
  const contact = getFormattedContactString(effLang);
  const shopPhone = promoComposerState.shopPhone || '+60149773924';
  const pharmacistPhone = promoComposerState.pharmacistPhone || '01110990693';
  const lastDate = customer.lastDate || 'Sebelum ini';
  const greeting = getTimeOfDayGreeting(langKey, options.refDate || null);
  const historyNote = getCustomerHistoryContext(customer, langKey);

  // Inject dynamic placeholders first, then resolve all Spintax {a|b|c} deterministically per customer
  const seed = hashStringDeterministic(
    `${promoActiveCampaign.id || ''}::${customer.id || customer.phone || name}::${promoCustomerVariantOffset[customer.id] || 0}`
  );

  let msg = template
    .replace(/\{greeting\}/g, greeting)
    .replace(/\{history_note\}/g, historyNote);

  msg = resolvePromoSpintax(msg, seed);

  msg = msg
    .replace(/\{name\}/g, name)
    .replace(/\{product\}/g, product)
    .replace(/\{offer_details\}/g, offerDetails)
    .replace(/\{promo_period\}/g, promoPeriod)
    .replace(/\{branch\}/g, branch)
    .replace(/\{contact\}/g, contact)
    .replace(/\{shop_phone\}/g, shopPhone)
    .replace(/\{pharmacist_phone\}/g, pharmacistPhone)
    .replace(/\{booking_cta\}/g, bookingCta)
    .replace(/\{booking_link\}/g, bookingLink)
    .replace(/\{last_date\}/g, lastDate);

  // Mandatory runtime guardrail: ensure PMG Pharmacy Kota Sentosa brand & booking link are always present
  msg = ensurePromoMessageBrandAndBooking(msg, {
    langKey, fullBrand, cleanBranch, bookingEnabled, bookingLink, rawBookingUrl, isHealthScreening
  });

  // Append polite customer opt-out footer (unless disabled or forceClassic)
  if (!options.omitOptOutFooter && !options.forceClassic) {
    msg += getCustomerOptOutFooter(customer, langKey);
  }

  // Auto sanitize any accidental replacement diamonds into clean bullet points
  msg = msg.replace(/\uFFFD/g, '•');

  return msg;
}

// ─── RENDERING UI ─────────────────────────────────────────────────────────────
function renderPromoBroadcastUI() {
  renderPromoCampaignHeader();
  renderPromoKpis();
  renderPromoComposer();
  renderPromoBookingConfigCard();
  renderPromoCustomerTable();
  if (typeof renderPromoFy2027GrowthStudio === 'function') renderPromoFy2027GrowthStudio();
  updateSyncBadgeState();
}

function renderPromoCampaignHeader() {
  if (typeof document === 'undefined') return;
  const select = document.getElementById('promoCampaignSelect');
  if (select) {
    select.innerHTML = promoCampaigns.map(c => {
      const isSel = c.id === promoActiveCampaign.id ? 'selected' : '';
      const count = (c.customers || []).length;
      return `<option value="${escHtml(c.id)}" ${isSel}>${escHtml(c.name)} (${count} customers)</option>`;
    }).join('');
  }

  const titleEl = document.getElementById('promoActiveCampaignTitle');
  if (titleEl && promoActiveCampaign) {
    titleEl.textContent = promoActiveCampaign.productName || promoActiveCampaign.name;
  }

  const badgeEl = document.getElementById('promoActiveCampaignBadge');
  if (badgeEl && promoActiveCampaign) {
    const custCount = (promoActiveCampaign.customers || []).length;
    const promoP = Number(promoActiveCampaign.promoPrice) || 0;
    const normalP = Number(promoActiveCampaign.normalPrice) || 0;
    let priceStr = '';
    if (promoP > 0 && normalP > promoP) {
      priceStr = ` · RM ${promoP.toFixed(2)} Promo (Normal RM ${normalP.toFixed(2)})`;
    } else if (promoP > 0) {
      priceStr = ` · RM ${promoP.toFixed(2)} Promo Price`;
    } else if (promoActiveCampaign.defaultPrice) {
      priceStr = ` · RM ${promoActiveCampaign.defaultPrice} Normal Price`;
    }
    badgeEl.textContent = `${custCount} Targeted Customers${priceStr}`;
  }
}

function renderPromoKpis() {
  if (typeof document === 'undefined') return;
  if (!promoActiveCampaign) return;
  const customers = promoActiveCampaign.customers || [];
  const totalCount = customers.length;
  const campaignId = promoActiveCampaign.id;

  let sentCount = 0;
  let optOutUnsentCount = 0;
  let validPhoneCount = 0;
  let totalHistoricalQty = 0;

  customers.forEach(c => {
    const st = getCustomerSentStatus(campaignId, c.id);
    if (st && st.sent) {
      sentCount++;
    } else if (isCustomerOptedOut(c)) {
      optOutUnsentCount++;
    }
    const val = validatePhoneNumber(c.phone);
    if (val.valid) validPhoneCount++;
    totalHistoricalQty += (Number(c.totalQty) || 1);
  });

  const pendingCount = Math.max(0, totalCount - sentCount - optOutUnsentCount);
  const pct = totalCount > 0 ? Math.round((sentCount / totalCount) * 100) : 0;

  const setEl = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setEl('promoKpiTotalCust', totalCount);
  setEl('promoKpiSent', sentCount);
  setEl('promoKpiPending', pendingCount);
  setEl('promoKpiReach', `${validPhoneCount} / ${totalCount} Valid`);
  setEl('promoKpiHistoricalQty', `${totalHistoricalQty} Cans Total`);
  setEl('promoProgressPct', `${pct}%`);

  const bar = document.getElementById('promoProgressBar');
  if (bar) {
    bar.style.width = `${pct}%`;
  }

  updateSendNextButton(customers, campaignId);
}

function updatePromoLangFilterDropdownCounts(customers) {
  const select = document.getElementById('promoLangSelect');
  if (!select || typeof select.querySelector !== 'function' || !Array.isArray(customers)) return;
  let zhCount = 0;
  let bmCount = 0;
  customers.forEach(c => {
    if (getCustomerClassifiedLanguage(c) === 'zh') zhCount++;
    else bmCount++;
  });
  const optAll = select.querySelector('option[value="all"]');
  const optZh = select.querySelector('option[value="zh"]');
  const optBm = select.querySelector('option[value="bm"]');
  if (optAll) optAll.textContent = `🌐 All Languages (${customers.length})`;
  if (optZh) optZh.textContent = `🇨🇳 华语 CN (${zhCount})`;
  if (optBm) optBm.textContent = `🇲🇾 BM / EN (${bmCount})`;
}

function updateSendNextButton(customers, campaignId) {
  updatePromoLangFilterDropdownCounts(customers);
  const btn = document.getElementById('promoSendNextBtn');
  if (!btn) return;

  const langFilter = promoFilter.language || 'all';
  const pool = langFilter === 'all'
    ? customers
    : customers.filter(c => {
        const cls = getCustomerClassifiedLanguage(c);
        return langFilter === 'zh' ? cls === 'zh' : cls !== 'zh';
      });

  const nextUnsent = pool.find(c => {
    const st = getCustomerSentStatus(campaignId, c.id);
    const val = validatePhoneNumber(c.phone);
    return (!st || !st.sent) && val.valid && !isCustomerOptedOut(c);
  });

  if (nextUnsent) {
    const effLang = getCustomerEffectiveLanguage(nextUnsent);
    const langFlag = effLang === 'zh'
      ? '🇨🇳 华语'
      : (effLang === 'bilingual' ? '🌐 双语' : (effLang === 'en' ? '🇬🇧 EN' : '🇲🇾 BM'));
    const remSec = getRemainingCooldownSeconds();
    btn.disabled = false;
    btn.classList.remove('opacity-50', 'cursor-not-allowed');
    if (remSec > 0) {
      btn.innerHTML = `<i class="fa-solid fa-hourglass-half text-base text-amber-200"></i> <span>⏳ Safe Cooldown (${remSec}s) · Next: <strong>${formatTitleCase(nextUnsent.name).slice(0, 16)}</strong> <span class="text-[10px] bg-black/20 px-1.5 py-0.5 rounded-full ml-1 font-normal">${langFlag}</span></span>`;
    } else {
      btn.innerHTML = `<i class="fa-brands fa-whatsapp text-lg"></i> <span>Send Next: <strong>${formatTitleCase(nextUnsent.name).slice(0, 18)}</strong> (${nextUnsent.phone}) <span class="text-[10px] bg-black/20 px-1.5 py-0.5 rounded-full ml-1 font-normal">${langFlag}</span></span>`;
    }
    btn.onclick = () => sendCustomerPromoWhatsApp(nextUnsent.id);

    // Background pre-warm shortened opt-out URL for next customer so send opens instantaneously
    if (typeof window !== 'undefined' && typeof window.pmgPrewarmShortUrls === 'function' && promoAntiBanConfig && promoAntiBanConfig.optOutFooterMode === 'link') {
      const nextUrl = buildCustomerOptOutUrl(nextUnsent);
      if (nextUrl) window.pmgPrewarmShortUrls([nextUrl]);
    }
  } else {
    btn.disabled = true;
    btn.classList.add('opacity-50', 'cursor-not-allowed');
    const langLabel = langFilter === 'zh' ? '🇨🇳 华语 ' : langFilter === 'bm' ? '🇲🇾 BM/EN ' : '';
    btn.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-400"></i> <span>All ${pool.length} ${langLabel}Eligible Customers Contacted! 🎉</span>`;
    btn.onclick = null;
  }
}

// ─── COMPOSER & POSTER ────────────────────────────────────────────────────────
function renderPromoComposer() {
  const lang = promoComposerState.language || 'auto';

  document.querySelectorAll('.promo-lang-btn').forEach(b => {
    const bLang = b.getAttribute('data-lang');
    if (bLang === lang) {
      b.classList.remove('bg-gray-100', 'text-gray-700', 'border-gray-300');
      b.classList.add('bg-emerald-600', 'text-white', 'border-emerald-700', 'shadow-sm');
    } else {
      b.classList.remove('bg-emerald-600', 'text-white', 'border-emerald-700', 'shadow-sm');
      b.classList.add('bg-gray-100', 'text-gray-700', 'border-gray-300');
    }
  });

  // Inputs
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && el.value !== (val || '')) el.value = val || '';
  };

  setVal('promoComposerOffer', promoComposerState.offerDetailsEn || promoComposerState.offerDetails);
  setVal('promoComposerOfferBm', promoComposerState.offerDetailsBm || promoComposerState.offerDetails);
  setVal('promoComposerOfferZh', promoComposerState.offerDetailsZh || promoComposerState.offerDetails);
  setVal('promoComposerPeriod', promoComposerState.promoPeriod);
  setVal('promoComposerBranch', promoComposerState.branchName);
  setVal('promoComposerShopPhone', promoComposerState.shopPhone);
  setVal('promoComposerPharmacistPhone', promoComposerState.pharmacistPhone);

  const autoCopyBox = document.getElementById('promoAutoCopyPosterCheckbox');
  if (autoCopyBox) {
    autoCopyBox.checked = Boolean(promoComposerState.autoCopyPoster);
  }

  // Textarea
  const textarea = document.getElementById('promoComposerTextarea');
  if (textarea) {
    textarea.value = getActivePromoTemplateText();
  }

  renderPosterPreviewUI();
  renderPromoChatPreview();
}

function handlePromoLangSwitch(langKey) {
  promoComposerState.language = langKey;
  savePromoComposerState();
  renderPromoComposer();
  renderPromoChatPreview();
  renderPromoCustomerTable();
}
window.handlePromoLangSwitch = handlePromoLangSwitch;

// Debounced input handler to eliminate typing lag
let promoComposerDebounceTimer = null;
function handleComposerInputChange() {
  const offer = document.getElementById('promoComposerOffer')?.value || '';
  const offerBm = document.getElementById('promoComposerOfferBm')?.value || '';
  const offerZh = document.getElementById('promoComposerOfferZh')?.value || '';
  const period = document.getElementById('promoComposerPeriod')?.value || '';
  const branch = document.getElementById('promoComposerBranch')?.value || '';
  const shop = document.getElementById('promoComposerShopPhone')?.value || '';
  const pharm = document.getElementById('promoComposerPharmacistPhone')?.value || '';
  const textarea = document.getElementById('promoComposerTextarea')?.value || '';

  // Clean any pasted \uFFFD replacement diamonds into bullets immediately
  const cleanOffer = offer.replace(/\uFFFD/g, '•');
  const cleanOfferBm = offerBm.replace(/\uFFFD/g, '•');
  const cleanOfferZh = offerZh.replace(/\uFFFD/g, '•');
  const cleanTextarea = textarea.replace(/\uFFFD/g, '•');

  promoComposerState.offerDetails = cleanOffer;
  promoComposerState.offerDetailsEn = cleanOffer;
  promoComposerState.offerDetailsBm = cleanOfferBm || cleanOffer;
  promoComposerState.offerDetailsZh = cleanOfferZh || cleanOffer;
  promoComposerState.promoPeriod = period;
  promoComposerState.branchName = branch;
  promoComposerState.shopPhone = shop;
  promoComposerState.pharmacistPhone = pharm;

  if (!promoComposerState.templates) {
    promoComposerState.templates = { bm: '', zh: '', bilingual: '', en: '', custom: '' };
  }

  // Live save textarea to the active language template so user edits take effect immediately!
  const activeLang = promoComposerState.language || 'auto';
  if (activeLang === 'custom') {
    promoComposerState.customText = cleanTextarea;
    promoComposerState.templates.custom = cleanTextarea;
  } else if (activeLang === 'auto') {
    // In auto mode, if user types Chinese characters, update zh template, else update bm template
    if (/[\u4e00-\u9fa5]/.test(cleanTextarea)) {
      promoComposerState.templates.zh = cleanTextarea;
    } else {
      promoComposerState.templates.bm = cleanTextarea;
    }
    promoComposerState.customText = cleanTextarea;
  } else {
    promoComposerState.templates[activeLang] = cleanTextarea;
    promoComposerState.customText = cleanTextarea;
  }

  // Update preview immediately, debounce saving to disk
  renderPromoChatPreview();

  clearTimeout(promoComposerDebounceTimer);
  promoComposerDebounceTimer = setTimeout(() => {
    savePromoComposerState();
  }, 300);
}
window.handleComposerInputChange = handleComposerInputChange;

// Auto-Translate Offer Text
function autoTranslatePromoOffer() {
  const englishText = document.getElementById('promoComposerOffer')?.value || '';
  if (!englishText.trim()) {
    showPromoToast('Please type an offer first, e.g. "Buy 2 Tins at RM210 Free 1 Shaker"');
    return;
  }

  const trans = translateEnglishPromo(englishText);
  promoComposerState.offerDetailsEn = englishText;
  promoComposerState.offerDetailsBm = trans.bm;
  promoComposerState.offerDetailsZh = trans.zh;
  promoComposerState.offerDetails = trans.bm; // Default dual

  const bmInput = document.getElementById('promoComposerOfferBm');
  if (bmInput) bmInput.value = trans.bm;
  const zhInput = document.getElementById('promoComposerOfferZh');
  if (zhInput) zhInput.value = trans.zh;

  savePromoComposerState();
  renderPromoChatPreview();
  showPromoToast('⚡ Auto-translated successfully to Bahasa Malaysia & 华语!');
}
window.autoTranslatePromoOffer = autoTranslatePromoOffer;

function insertPromoPlaceholder(tag) {
  const textarea = document.getElementById('promoComposerTextarea');
  if (!textarea) return;

  const start = textarea.selectionStart || 0;
  const end = textarea.selectionEnd || 0;
  const text = textarea.value;
  textarea.value = text.slice(0, start) + tag + text.slice(end);
  textarea.focus();
  textarea.selectionStart = textarea.selectionEnd = start + tag.length;

  promoComposerState.customText = textarea.value;
  promoComposerState.language = 'custom';
  savePromoComposerState();
  renderPromoChatPreview();
}
window.insertPromoPlaceholder = insertPromoPlaceholder;

// ─── POSTER IMAGE UPLOADER & CLIPBOARD (DUAL LANGUAGE: EN/BM & 华语) ─────────
function handlePosterFileSelected(event, langSlot = 'bm') {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    alert('Please upload a valid image file (JPG, PNG, WebP).');
    return;
  }

  // Check file size (< 4MB)
  if (file.size > 4 * 1024 * 1024) {
    alert('Image file is large. Converting and optimizing to ensure fast performance...');
  }

  const slot = (langSlot === 'zh') ? 'zh' : 'bm';
  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl = e.target.result;
    savePromoPoster(dataUrl, file.name, slot);
    renderPosterPreviewUI();
    renderPromoChatPreview();
    showPromoToast(`🖼️ ${slot === 'zh' ? '华语 (Chinese)' : 'EN / BM'} promotional poster attached!`);
  };
  reader.readAsDataURL(file);
}
window.handlePosterFileSelected = handlePosterFileSelected;

function removePromoPoster(langSlot = 'bm') {
  const slot = (langSlot === 'zh') ? 'zh' : 'bm';
  savePromoPoster('', '', slot);
  const inputId = slot === 'zh' ? 'promoPosterFileInputZh' : 'promoPosterFileInputBm';
  const fileInput = document.getElementById(inputId);
  if (fileInput) fileInput.value = '';
  const legacyInput = document.getElementById('promoPosterFileInput');
  if (legacyInput && slot === 'bm') legacyInput.value = '';
  renderPosterPreviewUI();
  renderPromoChatPreview();
  showPromoToast(`${slot === 'zh' ? '华语' : 'EN/BM'} poster removed.`);
}
window.removePromoPoster = removePromoPoster;

function toggleAutoCopyPoster(checkbox) {
  promoComposerState.autoCopyPoster = Boolean(checkbox.checked);
  savePromoComposerState();
}
window.toggleAutoCopyPoster = toggleAutoCopyPoster;

function toggleReuseWaTab(checkbox) {
  promoComposerState.reuseWaTab = Boolean(checkbox.checked);
  savePromoComposerState();
}
window.toggleReuseWaTab = toggleReuseWaTab;

function renderPosterPreviewUI() {
  if (typeof document === 'undefined') return;
  const card = document.getElementById('promoPosterCard');
  if (!card) return;

  // 1. EN / BM Poster Slot
  const bmUrl = promoComposerState.posterUrlBm || promoComposerState.posterUrl || '';
  const bmName = promoComposerState.posterFileNameBm || promoComposerState.posterFileName || 'poster-en.jpg';
  const previewImgBm = document.getElementById('promoPosterThumbBm') || document.getElementById('promoPosterThumb');
  const nameElBm = document.getElementById('promoPosterNameBm') || document.getElementById('promoPosterName');
  const emptyStateBm = document.getElementById('promoPosterEmptyStateBm') || document.getElementById('promoPosterEmptyState');
  const activeStateBm = document.getElementById('promoPosterActiveStateBm') || document.getElementById('promoPosterActiveState');

  if (bmUrl) {
    if (previewImgBm) previewImgBm.src = resolvePromoAssetUrl(bmUrl);
    if (nameElBm) nameElBm.textContent = bmName;
    if (emptyStateBm) emptyStateBm.classList.add('hidden');
    if (activeStateBm) activeStateBm.classList.remove('hidden');
  } else {
    if (emptyStateBm) emptyStateBm.classList.remove('hidden');
    if (activeStateBm) activeStateBm.classList.add('hidden');
  }

  // 2. Chinese (华语) Poster Slot
  const zhUrl = promoComposerState.posterUrlZh || '';
  const zhName = promoComposerState.posterFileNameZh || 'poster-zh.jpg';
  const previewImgZh = document.getElementById('promoPosterThumbZh');
  const nameElZh = document.getElementById('promoPosterNameZh');
  const emptyStateZh = document.getElementById('promoPosterEmptyStateZh');
  const activeStateZh = document.getElementById('promoPosterActiveStateZh');

  if (zhUrl) {
    if (previewImgZh) previewImgZh.src = resolvePromoAssetUrl(zhUrl);
    if (nameElZh) nameElZh.textContent = zhName;
    if (emptyStateZh) emptyStateZh.classList.add('hidden');
    if (activeStateZh) activeStateZh.classList.remove('hidden');
  } else {
    if (emptyStateZh) emptyStateZh.classList.remove('hidden');
    if (activeStateZh) activeStateZh.classList.add('hidden');
  }
}

async function copyPosterToClipboard(langSlot = 'bm', silent = false) {
  const slot = (langSlot === 'zh') ? 'zh' : 'bm';
  const posterInfo = getPosterForLanguage(slot);

  let blob = posterInfo.blob;
  if (!blob && posterInfo.rawUrl) {
    blob = await preparePosterBlobForSlot(posterInfo.langSlot, posterInfo.rawUrl);
  }
  if (!blob) {
    if (!silent) showPromoToast('No poster uploaded for this language slot yet.');
    return false;
  }

  try {
    if (navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      const label = posterInfo.langSlot === 'zh' ? '🇨🇳 华语 Poster' : '🇲🇾🇬🇧 EN/BM Poster';
      if (!silent) {
        showPromoToast(`📋 ${label} copied to clipboard! In WhatsApp, just press Ctrl+V to attach.`);
      }
      return true;
    } else {
      throw new Error('Clipboard API not supported in this browser context.');
    }
  } catch (err) {
    console.warn('[Promo Poster] Failed to copy poster to clipboard:', err);
    if (!silent) {
      showPromoToast('⚠️ Could not auto-copy image. You can drag the poster image directly into WhatsApp chat.');
    }
    return false;
  }
}
window.copyPosterToClipboard = copyPosterToClipboard;

// ─── CHAT PREVIEW ─────────────────────────────────────────────────────────────
function renderPromoChatPreview() {
  if (typeof document === 'undefined') return;
  const container = document.getElementById('promoChatPreviewContent');
  const badge = document.getElementById('promoPreviewCustomerBadge');
  const posterPreview = document.getElementById('promoChatPreviewPoster');
  if (!container) return;

  const customers = promoActiveCampaign ? (promoActiveCampaign.customers || []) : [];
  let sample = customers[0];
  let isSamplePreview = false;

  if (promoPreviewCustomerId) {
    sample = customers.find(c => c.id === promoPreviewCustomerId) || sample;
  }

  if (!sample) {
    if (promoActiveCampaign) {
      sample = {
        id: 'SAMPLE_PREVIEW',
        name: 'Tan Ah Kow / Siti Ahmad',
        phone: '60123456789',
        totalQty: 1,
        totalSpent: 0,
        lastDate: ''
      };
      isSamplePreview = true;
    } else {
      container.innerHTML = '<p class="text-gray-400 italic">No customers loaded for preview.</p>';
      return;
    }
  }

  const effLang = getCustomerEffectiveLanguage(sample);
  const langLabel = effLang === 'bilingual'
    ? '🌐 Bilingual (华语 + BM)'
    : (effLang === 'zh' ? '🇨🇳 华语 (Mandarin)' : (effLang === 'en' ? '🇬🇧 English' : '🇲🇾 Bahasa Malaysia / EN'));
  const posterInfo = getPosterForLanguage(effLang);
  const posterTag = posterInfo.url
    ? (posterInfo.langSlot === 'zh' ? ' · 🖼️ 华语 Poster' : ' · 🖼️ Poster Ready')
    : '';

  const styleInfo = getActiveDynamicStyleInfo(sample);
  const stylePill = styleInfo.enabled
    ? ` · <span class="font-bold text-indigo-700">${escHtml(styleInfo.label)}</span>`
    : '';

  if (badge) {
    badge.innerHTML = isSamplePreview
      ? `Sample Preview: <strong>${formatTitleCase(sample.name)}</strong> · <span class="font-bold text-emerald-800">${langLabel}${posterTag}</span>${stylePill}`
      : `Previewing for: <strong>${formatTitleCase(sample.name)}</strong> (${sample.phone || 'No phone'}) · <span class="font-bold text-emerald-800">${langLabel}${posterTag}</span>${stylePill}`;
  }

  const shuffleBtn = document.getElementById('promoPreviewShuffleBtn');
  if (shuffleBtn) {
    shuffleBtn.onclick = () => shuffleCustomerPromoVariation(sample.id);
  }
  const aiRewriteBtn = document.getElementById('promoPreviewAiRewriteBtn');
  if (aiRewriteBtn) {
    aiRewriteBtn.onclick = () => rewriteSingleCustomerMessageWithAi(sample.id);
  }

  // Poster preview in mockup (automatically switches between EN/BM & Chinese poster based on customer language!)
  if (posterPreview) {
    if (posterInfo.url) {
      posterPreview.classList.remove('hidden');
      const imgEl = typeof posterPreview.querySelector === 'function' ? posterPreview.querySelector('img') : null;
      if (imgEl) imgEl.src = posterInfo.url;
    } else {
      posterPreview.classList.add('hidden');
    }
  }

  // Pre-warm shortened booking link & opt-out URL for previewed customer so preview reflects short links seamlessly
  if (promoActiveCampaign && isCampaignBookingEnabled(promoActiveCampaign)) {
    prewarmCampaignBookingShortUrl(promoActiveCampaign, true);
  }
  if (!isSamplePreview && promoAntiBanConfig && promoAntiBanConfig.optOutFooterMode === 'link' && typeof window !== 'undefined' && typeof window.pmgShortenUrlsBatch === 'function') {
    const rawOptUrl = buildCustomerOptOutUrl(sample);
    const cachedUrl = (typeof window.pmgGetCachedShortUrl === 'function') ? window.pmgGetCachedShortUrl(rawOptUrl) : rawOptUrl;
    if (rawOptUrl && cachedUrl === rawOptUrl) {
      window.pmgShortenUrlsBatch([rawOptUrl], { timeoutMs: 3500 }).then((m) => {
        if (m && m[rawOptUrl] && m[rawOptUrl] !== rawOptUrl && (!promoPreviewCustomerId || promoPreviewCustomerId === sample.id)) {
          renderPromoChatPreview();
        }
      }).catch(() => {});
    }
  }

  const msg = generatePersonalizedMessage(sample);

  // Convert WhatsApp markdown (*bold*, _italic_, newlines) to HTML
  let formatted = escHtml(msg)
    .replace(/\n/g, '<br>')
    .replace(/\*([^*]+)\*/g, '<strong class="font-extrabold text-gray-900">$1</strong>')
    .replace(/_([^_]+)_/g, '<em class="italic">$1</em>');

  container.innerHTML = formatted;
}

// ─── FILTER & TABLE (OPTIMIZED & DEBOUNCED) ───────────────────────────────────
function filterPromoCustomers() {
  if (!promoActiveCampaign || !Array.isArray(promoActiveCampaign.customers)) return [];

  const rawList = promoActiveCampaign.customers;
  const campaignId = promoActiveCampaign.id;
  const q = (promoFilter.search || '').trim().toLowerCase();
  const status = promoFilter.status;
  const loyalty = promoFilter.loyalty;
  const langFilter = promoFilter.language || 'all';

  return rawList.filter(c => {
    // 1. Search query
    if (q) {
      const matchName = (c.name || '').toLowerCase().includes(q);
      const matchPhone = (c.phone || '').includes(q);
      const matchSp = (c.salespersons || []).some(sp => sp.toLowerCase().includes(q));
      if (!matchName && !matchPhone && !matchSp) return false;
    }

    // 2. Status filter (including Opted-Out filter)
    const st = getCustomerSentStatus(campaignId, c.id);
    const isSent = Boolean(st && st.sent);
    const isOptOut = isCustomerOptedOut(c);
    if (status === 'sent' && !isSent) return false;
    if (status === 'pending' && (isSent || isOptOut)) return false;
    if (status === 'optout' && !isOptOut) return false;

    // 3. Loyalty filter
    const qty = Number(c.totalQty) || 1;
    if (loyalty === 'vip' && qty < 3) return false;
    if (loyalty === 'regular' && qty !== 2) return false;
    if (loyalty === 'single' && qty !== 1) return false;

    // 4. Preferred Language filter
    if (langFilter !== 'all') {
      const clsLang = getCustomerClassifiedLanguage(c);
      if (langFilter === 'zh' && clsLang !== 'zh') return false;
      if (langFilter === 'bm' && clsLang === 'zh') return false;
    }

    return true;
  }).sort((a, b) => {
    if (promoFilter.sortBy === 'qty_desc') return (Number(b.totalQty) || 1) - (Number(a.totalQty) || 1);
    if (promoFilter.sortBy === 'spent_desc') return (Number(b.totalSpent) || 0) - (Number(a.totalSpent) || 0);
    if (promoFilter.sortBy === 'name_asc') return String(a.name || '').localeCompare(String(b.name || ''));
    return String(b.lastDate || '').localeCompare(String(a.lastDate || ''));
  });
}

function renderPromoCustomerTable() {
  const tbody = document.getElementById('promoCustomerTbody');
  const countEl = document.getElementById('promoFilteredCount');
  if (!tbody) return;

  const items = filterPromoCustomers();
  if (countEl) countEl.textContent = `${items.length} Customers`;

  if (items.length === 0) {
    const hasZeroTotal = !promoActiveCampaign || !Array.isArray(promoActiveCampaign.customers) || promoActiveCampaign.customers.length === 0;
    tbody.innerHTML = hasZeroTotal
      ? `
        <tr>
          <td colspan="6" class="text-center py-10 px-4 text-gray-500">
            <i class="fa-solid fa-file-csv text-4xl mb-3 text-emerald-500 block"></i>
            <p class="text-sm font-extrabold text-slate-800">Ready for Customer List Import</p>
            <p class="text-xs text-gray-500 mt-1 max-w-md mx-auto leading-relaxed">
              Upload one or more POS customer CSV files (e.g. Hypertension, Dyslipidemia &amp; Diabetes lists). Duplicates are merged automatically by phone number, and medication names are stripped for Malaysia PDPA compliance.
            </p>
            <button type="button" onclick="openUploadCustomerCsvModal()" class="mt-4 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer">
              <i class="fa-solid fa-file-circle-plus"></i>
              <span>Upload Customer CSV into This Campaign</span>
            </button>
          </td>
        </tr>`
      : `
        <tr>
          <td colspan="6" class="text-center py-12 text-gray-400">
            <i class="fa-solid fa-users-slash text-4xl mb-3 text-gray-300 block"></i>
            No customers found matching your filters.
            <p class="text-xs text-gray-400 mt-1">Try resetting the search or filter tabs above.</p>
          </td>
        </tr>`;
    return;
  }

  const campaignId = promoActiveCampaign.id;
  const totalDisplay = promoCurrentPage * PROMO_PAGE_SIZE;
  const displayed = items.slice(0, totalDisplay);

  const loadMoreBtn = document.getElementById('promoLoadMoreBtn');
  if (loadMoreBtn) {
    if (items.length > totalDisplay) {
      loadMoreBtn.classList.remove('hidden');
      loadMoreBtn.textContent = `Load More (${items.length - totalDisplay} remaining)`;
    } else {
      loadMoreBtn.classList.add('hidden');
    }
  }

  const rowsHtml = displayed.map((c, idx) => {
    const st = getCustomerSentStatus(campaignId, c.id);
    const isSent = Boolean(st && st.sent);
    const optOutRec = getCustomerOptOutRecord(c);
    const isOptOut = Boolean(optOutRec);
    const val = validatePhoneNumber(c.phone);
    const totalQty = Number(c.totalQty) || 1;
    const isVip = totalQty >= 3;
    const isRepeat = totalQty >= 2;
    const formattedName = formatTitleCase(c.name);
    const safeId = escHtml(c.id);

    // Language badge with 1-click toggle
    const effLang = getCustomerEffectiveLanguage(c);
    const detectedLang = detectCustomerLanguagePreference(c.name);
    let langBadge = '';
    if (effLang === 'zh') {
      langBadge = `<button type="button" onclick="toggleCustomerLangPref('${safeId}')" title="Click to switch between BM and 华语 (also switches poster)" class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition inline-flex items-center gap-1 cursor-pointer"><span>🇨🇳 华语</span> <i class="fa-solid fa-arrow-right-arrow-left text-[8px] opacity-60"></i></button>`;
    } else if (effLang === 'bilingual') {
      const hint = detectedLang === 'zh' ? '🇨🇳 华语' : '🇲🇾 BM';
      langBadge = `<button type="button" onclick="toggleCustomerLangPref('${safeId}')" title="Bilingual mode active (name detected: ${hint}). Click to lock this customer to 华语 or BM" class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition inline-flex items-center gap-1 cursor-pointer"><span>🌐 双语</span> <i class="fa-solid fa-arrow-right-arrow-left text-[8px] opacity-60"></i></button>`;
    } else if (effLang === 'en') {
      langBadge = `<button type="button" onclick="toggleCustomerLangPref('${safeId}')" title="English mode active. Click to switch between 华语 and BM" class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition inline-flex items-center gap-1 cursor-pointer"><span>🇬🇧 EN</span> <i class="fa-solid fa-arrow-right-arrow-left text-[8px] opacity-60"></i></button>`;
    } else {
      langBadge = `<button type="button" onclick="toggleCustomerLangPref('${safeId}')" title="Click to switch between BM and 华语 (also switches poster)" class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition inline-flex items-center gap-1 cursor-pointer"><span>🇲🇾 BM</span> <i class="fa-solid fa-arrow-right-arrow-left text-[8px] opacity-60"></i></button>`;
    }

    let statusBadge = '';
    if (isOptOut) {
      const autoLabel = optOutRec.source === 'customer_self_link' ? 'Auto' : 'DND';
      statusBadge = `
        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300" title="Customer opted out from future promos">
          <i class="fa-solid fa-bell-slash text-rose-600"></i> Opted Out (${autoLabel})
        </span>`;
    } else if (isSent) {
      const timeStr = st.sentAt ? new Date(st.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Done';
      const byTag = st.sentBy ? ` · ${escHtml(String(st.sentBy).split(' ')[0])}` : '';
      statusBadge = `
        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300" title="${escHtml(st.sentBy ? `Sent by ${st.sentBy}` : 'Sent')}">
          <i class="fa-solid fa-circle-check text-emerald-600"></i> Sent (${timeStr}${byTag})
        </span>`;
    } else {
      statusBadge = `
        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
          <i class="fa-regular fa-clock text-amber-500"></i> Pending
        </span>`;
    }

    let phoneHtml = '';
    if (val.valid) {
      phoneHtml = `
        <div class="flex items-center gap-1.5">
          <span class="font-mono text-xs font-semibold ${isOptOut ? 'text-gray-400 line-through' : 'text-gray-800'}">${val.cleanPhone}</span>
        </div>`;
    } else if (val.isLandline) {
      phoneHtml = `
        <div class="flex items-center gap-1">
          <span class="font-mono text-xs text-amber-800">${val.displayPhone}</span>
          <span class="text-[10px] px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded font-bold" title="Sarawak Landline (Cannot receive WhatsApp)">Landline</span>
        </div>`;
    } else {
      phoneHtml = `
        <span class="font-mono text-xs text-rose-600 italic">${val.displayPhone || 'No phone'} (Invalid)</span>`;
    }

    return `
      <tr id="promoRow_${safeId}" class="border-b border-gray-100 hover:bg-emerald-50/30 transition ${isOptOut ? 'bg-rose-50/40 opacity-80' : (isSent ? 'bg-slate-50/50' : '')}">
        <td class="p-3 text-center text-xs text-gray-400 font-mono">${idx + 1}</td>

        <td class="p-3">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-bold text-xs ${isOptOut ? 'text-gray-500 line-through' : 'text-gray-900'}">${escHtml(formattedName)}</span>
            ${isVip ? '<span class="px-1.5 py-0.2 rounded text-[10px] font-black bg-purple-100 text-purple-800 border border-purple-200">⭐ VIP</span>' : (isRepeat ? '<span class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-blue-100 text-blue-800">Repeat</span>' : '')}
            ${langBadge}
          </div>
          <div class="text-[11px] text-gray-400 flex items-center gap-2 mt-0.5">
            <span>Last bought: ${c.lastDate ? escHtml(c.lastDate.slice(0, 10)) : 'N/A'}</span>
            <span>·</span>
            <span>Spent: RM ${(Number(c.totalSpent) || 0).toFixed(0)}</span>
          </div>
        </td>

        <td class="p-3">
          ${phoneHtml}
        </td>

        <td class="p-3 text-center">
          <span class="font-extrabold text-xs text-gray-800">${totalQty}</span>
          <span class="text-[10px] text-gray-400 block">units</span>
        </td>

        <td class="p-3 text-center promo-status-cell">
          ${statusBadge}
        </td>

        <td class="p-3 text-center promo-action-cell">
          <div class="flex items-center justify-center gap-1.5">
            ${isOptOut
              ? `<button type="button" disabled class="px-2.5 py-1.5 rounded-lg bg-rose-100 text-rose-500 border border-rose-200 font-bold text-xs flex items-center gap-1 cursor-not-allowed" title="Blocked: Customer opted out of promos"><i class="fa-solid fa-ban text-xs"></i><span>Blocked</span></button>`
              : `<button type="button" data-action="promo-send" onclick="sendCustomerPromoWhatsApp('${safeId}')"
                  class="promo-send-btn px-3 py-1.5 rounded-lg ${isSent ? 'bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700 border border-gray-300' : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'} font-bold text-xs flex items-center gap-1 transition cursor-pointer"
                  title="Open WhatsApp chat with dynamic anti-ban message & shortened self-opt-out link">
                  <i class="fa-brands fa-whatsapp text-sm"></i>
                  <span>${isSent ? 'Resend' : 'Send'}</span>
                </button>`
            }

            <button type="button" onclick="previewPromoCustomerMessageModal('${safeId}')"
              class="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center text-xs transition cursor-pointer"
              title="Preview unique message & language poster for this customer">
              <i class="fa-regular fa-eye"></i>
            </button>

            <button type="button" onclick="toggleCustomerOptOutFromRow('${safeId}')"
              class="w-7 h-7 rounded-lg ${isOptOut ? 'bg-rose-600 text-white hover:bg-emerald-600' : 'bg-gray-100 text-gray-400 hover:bg-rose-100 hover:text-rose-600'} flex items-center justify-center text-xs transition cursor-pointer"
              title="${isOptOut ? 'Re-enable promos for this customer' : 'Opt-Out (Do Not Send future promos)'}">
              <i class="fa-solid ${isOptOut ? 'fa-bell' : 'fa-bell-slash'}"></i>
            </button>

            <button type="button" onclick="toggleCustomerPromoSentManual('${safeId}')"
              class="w-7 h-7 rounded-lg ${isSent ? 'bg-emerald-50 text-emerald-700 hover:bg-rose-50 hover:text-rose-600' : 'bg-gray-100 text-gray-400 hover:bg-emerald-50 hover:text-emerald-600'} flex items-center justify-center text-xs transition cursor-pointer"
              title="${isSent ? 'Mark as Pending' : 'Mark as Sent'}">
              <i class="fa-solid ${isSent ? 'fa-check' : 'fa-circle-check'}"></i>
            </button>
          </div>
        </td>
      </tr>`;
  }).join('');

  tbody.innerHTML = rowsHtml;
}

function updateSingleCustomerRowInTable(customerId) {
  const safeId = String(customerId);
  const tr = document.getElementById(`promoRow_${safeId}`);
  if (tr) {
    const statusCell = tr.querySelector('.promo-status-cell');
    const actionCell = tr.querySelector('.promo-action-cell');
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const staffLabel = getPromoCurrentStaffLabel();
    const byTag = staffLabel ? ` · ${escHtml(String(staffLabel).split(' ')[0])}` : '';
    if (statusCell) {
      statusCell.innerHTML = `
        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300" title="${escHtml(`Sent by ${staffLabel}`)}">
          <i class="fa-solid fa-circle-check text-emerald-600"></i> Sent (${timeStr}${byTag})
        </span>`;
    }
    if (actionCell) {
      const sendBtn = actionCell.querySelector('[data-action="promo-send"]');
      if (sendBtn) {
        sendBtn.className = 'promo-send-btn px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-emerald-50 text-gray-700 hover:text-emerald-700 border border-gray-300 font-bold text-xs flex items-center gap-1 transition cursor-pointer';
        sendBtn.innerHTML = '<i class="fa-brands fa-whatsapp text-sm"></i> <span>Resend</span>';
      }
    }
    tr.classList.add('bg-slate-50/50');
  }
}

function toggleCustomerLangPref(customerId) {
  if (!promoActiveCampaign) return;
  const campaignId = promoActiveCampaign.id;
  const cust = (promoActiveCampaign.customers || []).find(c => c.id === customerId);
  if (!cust) return;

  const current = getCustomerEffectiveLanguage(cust);
  const nextLang = (current === 'zh' || current === 'bm')
    ? (current === 'zh' ? 'bm' : 'zh')
    : getCustomerClassifiedLanguage(cust);
  promoPreviewCustomerId = customerId;
  setCustomerLanguageOverride(campaignId, customerId, nextLang);
  showPromoToast(`Language & Poster for ${formatTitleCase(cust.name)} set to ${nextLang === 'zh' ? '🇨🇳 华语' : '🇲🇾 Bahasa Malaysia / EN'}`);
}
window.toggleCustomerLangPref = toggleCustomerLangPref;

// ─── SENDING WHATSAPP ─────────────────────────────────────────────────────────
function sendCustomerPromoWhatsApp(customerId) {
  if (!promoActiveCampaign) return;
  const cust = (promoActiveCampaign.customers || []).find(c => c.id === customerId);
  if (!cust) return;

  // Hard Opt-Out Block: Never message customers who opted out via self-link or manual STOP
  if (isCustomerOptedOut(cust)) {
    const rec = getCustomerOptOutRecord(cust);
    const src = rec && rec.source === 'customer_self_link' ? 'their 1-tap Opt-Out link' : 'staff Opt-Out list';
    alert(`🔕 Blocked by Opt-Out Protection:\n\n"${formatTitleCase(cust.name)}" (${cust.phone || 'No phone'}) unsubscribed via ${src}.\n\nTo protect your WhatsApp account from spam reports, sending is disabled. You can re-enable them in the Opt-Out List if they ask to opt back in.`);
    return;
  }

  const val = validatePhoneNumber(cust.phone);
  if (!val.valid) {
    if (val.isLandline) {
      alert(`Customer "${cust.name}" has a Sarawak landline number (${cust.phone}). WhatsApp cannot be sent to landlines.`);
    } else {
      alert(`Customer "${cust.name}" has an invalid phone number: "${cust.phone}". Please verify their number in POS.`);
    }
    return;
  }

  // Soft Anti-Ban Pacing & Daily Safe Quota Check
  if (!checkAntiBanBeforeSend(cust)) {
    return;
  }

  promoPreviewCustomerId = cust.id;
  const effLang = getCustomerEffectiveLanguage(cust);

  // 1. Generate personalized anti-ban dynamic message synchronously
  const msg = generatePersonalizedMessage(cust).replace(/\uFFFD/g, '•');

  // 2. Direct WhatsApp URL (openUniversalWhatsApp automatically shortens the ?u= self-opt-out URL via Google Apps Script!)
  const waUrl = (typeof buildUniversalWhatsAppUrl === 'function')
    ? buildUniversalWhatsAppUrl(val.cleanPhone, msg)
    : `https://api.whatsapp.com/send?phone=${val.cleanPhone}&text=${encodeURIComponent(msg)}`;

  // 3. Open WhatsApp Web / App (automatically shortens ?u=... URL via TinyURL / is.gd bridge when js/data.js is loaded)
  const targetWindow = (promoComposerState.reuseWaTab !== false) ? 'pmg_whatsapp_chat_window' : '_blank';
  if (typeof openUniversalWhatsApp === 'function') {
    openUniversalWhatsApp(val.cleanPhone, msg);
  } else {
    try {
      const win = window.open(waUrl, targetWindow);
      if (!win) {
        const a = document.createElement('a');
        a.href = waUrl;
        a.target = targetWindow;
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 100);
      }
    } catch (_) {
      window.open(waUrl, targetWindow);
    }
  }

  // 4. Auto-copy customer's language-matched poster to clipboard in background (non-blocking, 0ms lag!)
  if (promoComposerState.autoCopyPoster) {
    const posterInfo = getPosterForLanguage(effLang);
    const posterLangLabel = posterInfo.langSlot === 'zh' ? '🇨🇳 华语 Poster' : '🇲🇾🇬🇧 EN/BM Poster';
    if (posterInfo.blob && navigator.clipboard && navigator.clipboard.write) {
      navigator.clipboard.write([
        new ClipboardItem({ 'image/png': posterInfo.blob })
      ]).then(() => {
        showPromoToast(`${posterLangLabel} copied! Opening WhatsApp for ${formatTitleCase(cust.name)}... (Press Ctrl + V in chat to paste poster)`);
      }).catch(err => {
        console.warn('[PMG Promo] Clipboard copy failed:', err);
      });
    } else if (posterInfo.rawUrl) {
      copyPosterToClipboard(posterInfo.langSlot, true).then((copied) => {
        if (copied) {
          showPromoToast(`${posterLangLabel} copied! Opening WhatsApp for ${formatTitleCase(cust.name)}... (Press Ctrl + V in chat to paste poster)`);
        }
      });
    }
  }

  // 5. Log outbound send, start randomized human cooldown, and update status in 0ms
  const campaignId = promoActiveCampaign.id;
  recordPromoOutboundSend(cust.id, val.cleanPhone, campaignId);
  setCustomerSentStatus(campaignId, cust.id, true);
  updateSingleCustomerRowInTable(cust.id);
  renderPromoKpis();
  renderPromoChatPreview();
  renderPromoAntiBanShieldUI();
}
window.sendCustomerPromoWhatsApp = sendCustomerPromoWhatsApp;

function copyCustomerPromoMessage(customerId) {
  if (!promoActiveCampaign) return;
  const cust = (promoActiveCampaign.customers || []).find(c => c.id === customerId);
  if (!cust) return;

  const msg = generatePersonalizedMessage(cust).replace(/\uFFFD/g, '•');
  if (navigator.clipboard) {
    navigator.clipboard.writeText(msg).then(() => {
      showPromoToast(`Message for ${formatTitleCase(cust.name)} copied to clipboard!`);
    });
  }
}
window.copyCustomerPromoMessage = copyCustomerPromoMessage;

function toggleCustomerPromoSentManual(customerId) {
  if (!promoActiveCampaign) return;
  const campaignId = promoActiveCampaign.id;
  const st = getCustomerSentStatus(campaignId, customerId);
  const willBeSent = !Boolean(st && st.sent);
  setCustomerSentStatus(campaignId, customerId, willBeSent);
  renderPromoCustomerTable();
}
window.toggleCustomerPromoSentManual = toggleCustomerPromoSentManual;

function previewPromoCustomerMessageModal(customerId) {
  if (!promoActiveCampaign) return;
  const cust = (promoActiveCampaign.customers || []).find(c => c.id === customerId);
  if (!cust) return;

  promoPreviewCustomerId = customerId;
  renderPromoChatPreview();

  const msg = generatePersonalizedMessage(cust).replace(/\uFFFD/g, '•');
  const modal = document.getElementById('promoPreviewModal');
  const modalTitle = document.getElementById('promoModalCustomerTitle') || document.getElementById('promoModalCustomerName');
  const modalBody = document.getElementById('promoModalMessageBody');
  const modalSendBtn = document.getElementById('promoModalSendBtn');

  if (modal && modalBody) {
    const effLang = getCustomerEffectiveLanguage(cust);
    const posterLabel = effLang === 'zh' ? '🇨🇳 华语 Poster' : '🇲🇾🇬🇧 EN/BM Poster';
    if (modalTitle) modalTitle.textContent = `${cust.name} (${cust.phone}) · ${posterLabel}`;
    modalBody.value = msg;
    if (modalSendBtn) {
      modalSendBtn.onclick = () => {
        sendCustomerPromoWhatsApp(cust.id);
        closePromoPreviewModal();
      };
    }
    modal.classList.remove('hidden');
  }
}
window.previewPromoCustomerMessageModal = previewPromoCustomerMessageModal;

function closePromoPreviewModal() {
  const modal = document.getElementById('promoPreviewModal');
  if (modal) modal.classList.add('hidden');
}
window.closePromoPreviewModal = closePromoPreviewModal;

function resetCampaignSentStatus() {
  if (!promoActiveCampaign) return;
  const count = Object.keys(promoProgressMap[promoActiveCampaign.id] || {}).length;
  if (count === 0) {
    showPromoToast('No sent records to reset in this campaign.');
    return;
  }
  if (!confirm(`Are you sure you want to reset all ${count} sent records for "${promoActiveCampaign.name}" back to Pending?`)) {
    return;
  }
  if (typeof recordPromoTombstone === 'function') recordPromoTombstone('campaignReset', promoActiveCampaign.id);
  promoCampaignResetMap[promoActiveCampaign.id] = new Date().toISOString();
  delete promoProgressMap[promoActiveCampaign.id];
  savePromoProgress({ immediate: true });
  renderPromoKpis();
  renderPromoCustomerTable();
  showPromoToast('Campaign progress reset to 0% Pending.');
}
window.resetCampaignSentStatus = resetCampaignSentStatus;

// ─── FILTER HANDLERS ──────────────────────────────────────────────────────────
function setPromoStatusFilter(status) {
  promoFilter.status = status;
  promoCurrentPage = 1;
  document.querySelectorAll('.promo-status-tab').forEach(t => {
    const tStat = t.getAttribute('data-status');
    if (tStat === status) {
      t.classList.add('text-emerald-700', 'border-emerald-600', 'font-bold');
      t.classList.remove('text-gray-500', 'border-transparent', 'font-medium');
    } else {
      t.classList.remove('text-emerald-700', 'border-emerald-600', 'font-bold');
      t.classList.add('text-gray-500', 'border-transparent', 'font-medium');
    }
  });
  renderPromoCustomerTable();
}
window.setPromoStatusFilter = setPromoStatusFilter;

let promoSearchDebounceTimer = null;
function handlePromoSearch(val) {
  clearTimeout(promoSearchDebounceTimer);
  promoSearchDebounceTimer = setTimeout(() => {
    promoFilter.search = val;
    promoCurrentPage = 1;
    renderPromoCustomerTable();
  }, 150);
}
window.handlePromoSearch = handlePromoSearch;

function setPromoLoyaltyFilter(val) {
  promoFilter.loyalty = val;
  promoCurrentPage = 1;
  renderPromoCustomerTable();
}
window.setPromoLoyaltyFilter = setPromoLoyaltyFilter;

function setPromoLangFilter(val) {
  promoFilter.language = val || 'all';
  promoCurrentPage = 1;

  const select = document.getElementById('promoLangSelect');
  if (select && select.value !== promoFilter.language) {
    select.value = promoFilter.language;
  }

  const copyBtn = document.getElementById('promoCopyFilteredPosterBtn');
  const copyLabel = document.getElementById('promoCopyFilteredPosterLabel');
  if (copyBtn) {
    if (promoFilter.language === 'zh') {
      copyBtn.classList.remove('hidden');
      if (copyLabel) copyLabel.textContent = 'Copy 🇨🇳 华语 Poster';
    } else if (promoFilter.language === 'bm') {
      copyBtn.classList.remove('hidden');
      if (copyLabel) copyLabel.textContent = 'Copy 🇲🇾 BM/EN Poster';
    } else {
      copyBtn.classList.add('hidden');
    }
  }

  renderPromoCustomerTable();
  renderPromoKpis();
}
window.setPromoLangFilter = setPromoLangFilter;

function copyFilteredLanguagePoster() {
  const slot = promoFilter.language === 'zh' ? 'zh' : 'bm';
  if (typeof copyPosterToClipboard === 'function') {
    copyPosterToClipboard(slot, false);
  }
}
window.copyFilteredLanguagePoster = copyFilteredLanguagePoster;

function setPromoSortBy(val) {
  promoFilter.sortBy = val;
  promoCurrentPage = 1;
  renderPromoCustomerTable();
}
window.setPromoSortBy = setPromoSortBy;

function loadMorePromoCustomers() {
  promoCurrentPage++;
  renderPromoCustomerTable();
}
window.loadMorePromoCustomers = loadMorePromoCustomers;

function switchPromoCampaign(campaignId) {
  const found = promoCampaigns.find(c => c.id === campaignId);
  if (!found) return;

  promoActiveCampaign = found;
  localStorage.setItem(STORAGE_PROMO_ACTIVE_ID, campaignId);
  promoCurrentPage = 1;
  promoPreviewCustomerId = null;

  applyCampaignDefaultsToComposer(found, true);

  renderPromoCampaignHeader();
  renderPromoKpis();
  renderPromoComposer();
  renderPromoBookingConfigCard();
  renderPromoCustomerTable();
  prewarmCampaignBookingShortUrl(found, true);
}
window.switchPromoCampaign = switchPromoCampaign;

// ─── TOAST NOTIFICATIONS ──────────────────────────────────────────────────────
function showPromoToast(msg) {
  if (typeof document === 'undefined') return;
  let toast = document.getElementById('promoToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'promoToast';
    toast.className = 'fixed bottom-5 right-5 z-50 px-4 py-3 bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-2xl transition-all duration-300 opacity-0 translate-y-3 pointer-events-none flex items-center gap-2 border border-slate-700';
    document.body.appendChild(toast);
  }
  toast.innerHTML = `<i class="fa-solid fa-circle-info text-emerald-400"></i> <span>${escHtml(msg)}</span>`;
  toast.classList.remove('opacity-0', 'translate-y-3', 'pointer-events-none');
  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-3', 'pointer-events-none');
  }, 3500);
}

// ─── CSV UPLOAD & IMPORT + CARDIOMETABOLIC (HTN / LIPID / DM) FILTER ──────────
const PROMO_CARDIO_HTN_RE = /\b(amlodipine|nifedipine|felodipine|lercanidipine|diltiazem|verapamil|hovasc|amlibon|alovasc|vamlo|norvasc|amlopin|adalat|plendil|zanidip|cordipin|valsartan|losartan|telmisartan|irbesartan|candesartan|olmesartan|azilsartan|exforge|amval|diovan|co-diovan|micardis|twinsta|twynsta|cozaar|hyzaar|aprovel|coaprovel|atacand|sevikar|olmetec|losart|telma|valsart|covance|tozaar|prexum|perindopril|enalapril|lisinopril|ramipril|captopril|imidapril|fosinopril|coversyl|coveram|prexanil|perinace|renitec|tritace|zestril|conversyl|propril|perind|atenolol|bisoprolol|metoprolol|carvedilol|nebivolol|propranolol|labetalol|normaten|concor|bisocor|nebilet|betaloc|tenormin|inderal|dilatrend|coryol|bisop|hydrochlorothiazide|hydrochlorzide|hctz|hct|indapamide|chlorthalidone|furosemide|frusemide|spironolactone|eplerenone|bumetanide|amlor|natrilix|lasix|rasitol|aldac|spiro|prazosin|doxazosin|terazosin|methyldopa|clonidine|moxonidine|hydralazine|sacubitril|entresto|cardura|minipress|aldomet|physiotens|triplixam|bi-prexum|lodoz|caduet)\b/i;
const PROMO_CARDIO_LIPID_RE = /\b(atorvastatin|rosuvastatin|simvastatin|pravastatin|pitavastatin|fluvastatin|lovastatin|liptor|lipitor|storvas|rotaqor|crystorvas|lipiduce|atocor|atorva|crestor|rosuvid|rosucor|rosulip|rosuva|crevast|zyrova|simvor|zocor|simvacor|simva|vasolip|livalo|pravachol|caduet|ezetimibe|ezetrol|vytorin|atozet|rosuzet|ezelip|fenofibrate|gemfibrozil|bezafibrate|ciprofibrate|lipanthyl|ezenol|apo-feno|fenolix|lopid|bezalip|evolocumab|alirocumab|inclisiran|repatha|praluent|omacor|bempedoic)\b/i;
const PROMO_CARDIO_DM_RE = /\b(metformin|glucophage|diabetmin|metfor|glycomet|empagliflozin|dapagliflozin|canagliflozin|ertugliflozin|luseogliflozin|luseoglifozin|lusefi|jardiance|forxiga|xigduo|synjardy|glyxambi|qtern|invokana|steglatro|sitagliptin|vildagliptin|linagliptin|saxagliptin|alogliptin|teneligliptin|januvia|janumet|galvus|trajenta|onglyza|kombiglyze|sitaglipt|vildag|linaglipt|gliclazide|glimepiride|glibenclamide|glipizide|diamicron|amaryl|daonil|glidiab|glicla|glimep|pioglitazone|acarbose|repaglinide|actos|glucobay|novonorm|semaglutide|liraglutide|dulaglutide|tirzepatide|exenatide|ozempic|rybelsus|victoza|trulicity|mounjaro|saxenda|finerenone|firialta|insulin|lantus|toujeo|tresiba|levemir|novorapid|novomix|humalog|humulin|actrapid|insulatard|mixtard|apidra|ryzodeg|fiasp|soliqua|xultophy|basaglar)\b/i;
const PROMO_CARDIO_EXCLUDE_ROUTE_RE = /\b(eye\s*drops?|ophthalmic|topical|cream|oint|ointment|shampoo|nasal\s*spray)\b/i;

function classifyCardiometabolicMedication(itemName = '', description = '') {
  const combined = `${String(itemName || '')} ${String(description || '')}`.trim();
  if (!combined || PROMO_CARDIO_EXCLUDE_ROUTE_RE.test(combined)) {
    return { matched: false, htn: false, lipid: false, dm: false };
  }
  const htn = PROMO_CARDIO_HTN_RE.test(combined);
  const lipid = PROMO_CARDIO_LIPID_RE.test(combined);
  const dm = PROMO_CARDIO_DM_RE.test(combined);
  return { matched: htn || lipid || dm, htn, lipid, dm };
}

function openUploadCustomerCsvModal() {
  const modal = document.getElementById('promoCsvUploadModal');
  const mergeRadio = document.getElementById('promoCsvModeMergeActive');
  const newRadio = document.getElementById('promoCsvModeNewCampaign');
  const chronicCheckbox = document.getElementById('promoCsvFilterChronicCheckbox');
  const activeNameEl = document.getElementById('promoCsvActiveCampaignName');
  const isHealthScreening = Boolean(promoActiveCampaign && promoActiveCampaign.campaignType === 'health_screening');
  const isHealthOrEmpty = Boolean(
    promoActiveCampaign && (
      isHealthScreening ||
      !Array.isArray(promoActiveCampaign.customers) ||
      promoActiveCampaign.customers.length === 0
    )
  );
  if (activeNameEl && promoActiveCampaign) {
    activeNameEl.textContent = promoActiveCampaign.name || promoActiveCampaign.productName || 'Current Campaign';
  }
  if (mergeRadio && newRadio) {
    mergeRadio.checked = isHealthOrEmpty;
    newRadio.checked = !isHealthOrEmpty;
  }
  if (chronicCheckbox) {
    chronicCheckbox.checked = isHealthScreening;
  }
  if (modal) modal.classList.remove('hidden');
}
window.openUploadCustomerCsvModal = openUploadCustomerCsvModal;

function closeUploadCustomerCsvModal() {
  const modal = document.getElementById('promoCsvUploadModal');
  if (modal) modal.classList.add('hidden');
}
window.closeUploadCustomerCsvModal = closeUploadCustomerCsvModal;

function parseCsvFileToCustomers(csvText, options = {}) {
  const filterCardiometabolicOnly = Boolean(options && options.filterCardiometabolicOnly);
  const lines = String(csvText || '').split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) throw new Error('CSV file is empty or does not contain data.');

  function parseLine(text) {
    const res = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') inQuotes = !inQuotes;
      else if (c === ',' && !inQuotes) {
        res.push(cur.trim());
        cur = '';
      } else {
        cur += c;
      }
    }
    res.push(cur.trim());
    return res;
  }

  // Scan the first 15 rows to locate the actual column header row (skips POS metadata like "@@##Write Time:17112026 100240")
  let headerLineIdx = 0;
  let rawHeaders = [];
  let nameIdx = -1;
  let phoneIdx = -1;

  const findColInHeaders = (headers, ...keywords) => {
    for (const kw of keywords) {
      const idx = headers.findIndex(h => h === kw || h.includes(kw));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const maxScan = Math.min(lines.length, 15);
  for (let idx = 0; idx < maxScan; idx++) {
    const candidateHeaders = parseLine(lines[idx]).map(h => h.toLowerCase().trim());
    if (candidateHeaders.length < 2) continue;
    const candidateNameIdx = findColInHeaders(candidateHeaders, 'client name', 'customer name', 'nama pelanggan', 'pelanggan', 'customer', 'name', 'nama');
    const candidatePhoneIdx = findColInHeaders(candidateHeaders, 'recipient contact', 'client mobile', 'customer mobile', 'mobile', 'no tel', 'phone', 'tel', 'hp', 'contact');
    if (candidateNameIdx !== -1 || candidatePhoneIdx !== -1) {
      headerLineIdx = idx;
      rawHeaders = candidateHeaders;
      nameIdx = candidateNameIdx;
      phoneIdx = candidatePhoneIdx;
      break;
    }
  }

  if (nameIdx === -1 && phoneIdx === -1) {
    throw new Error('Could not detect "Client Name" or "Client Mobile" / "Recipient Contact" columns in this CSV.');
  }

  const findCol = (...keywords) => findColInHeaders(rawHeaders, ...keywords);

  const statusIdx = findCol('sales status', 'status');
  const dateIdx = findCol('sales date', 'tarikh jualan', 'date', 'tarikh');
  const itemIdx = findCol('item name', 'product name', 'nama item', 'nama produk', 'item description', 'description', 'product', 'produk');
  const descIdx = findCol('description');
  const codeIdx = findCol('item code', 'product code', 'kod item', 'kod produk', 'sku', 'code', 'kod');
  const priceIdx = findCol('unit price', 'price', 'harga seunit', 'harga', 'amount');
  const subTotalIdx = findCol('sub total (incl tax)', 'sub total', 'subtotal', 'total amount');
  const qtyIdx = findCol('sales quantity', 'quantity', 'kuantiti jualan', 'kuantiti', 'qty');
  const spIdx = findCol('sales item person', 'salesperson', 'staff', 'pic');

  const customerMap = new Map();
  const productCountMap = {};
  let detectedProductCode = '';
  let totalRowsScanned = 0;
  let matchedRows = 0;
  let skippedNonChronicRows = 0;
  const htnKeys = new Set();
  const lipidKeys = new Set();
  const dmKeys = new Set();

  for (let i = headerLineIdx + 1; i < lines.length; i++) {
    const row = parseLine(lines[i]);
    if (row.length < 2) continue;
    totalRowsScanned++;

    if (statusIdx !== -1 && row[statusIdx]) {
      const stVal = row[statusIdx].toLowerCase().trim();
      if (stVal && stVal !== 'completed' && (stVal.includes('cancel') || stVal.includes('void') || stVal === 'sales status')) {
        continue;
      }
    }

    const rawName = (nameIdx !== -1 && row[nameIdx] !== undefined)
      ? String(row[nameIdx]).replace(/^\*+/, '').trim()
      : '';
    const rawPhone = (phoneIdx !== -1 && row[phoneIdx] !== undefined)
      ? cleanPhoneForWhatsApp(row[phoneIdx])
      : '';
    const rawDate = (dateIdx !== -1 && row[dateIdx] !== undefined) ? row[dateIdx] : '';
    const rawItem = (itemIdx !== -1 && row[itemIdx] !== undefined) ? row[itemIdx] : 'Special Offer Product';
    const rawDesc = (descIdx !== -1 && row[descIdx] !== undefined) ? row[descIdx] : '';
    const rawCode = (codeIdx !== -1 && row[codeIdx] !== undefined) ? row[codeIdx] : '';
    const rawPrice = (priceIdx !== -1 && row[priceIdx] !== undefined) ? (parseFloat(row[priceIdx]) || 0) : 0;
    const rawQty = (qtyIdx !== -1 && row[qtyIdx] !== undefined) ? (parseFloat(row[qtyIdx]) || 1) : 1;
    const rawSubTotal = (subTotalIdx !== -1 && row[subTotalIdx] !== undefined)
      ? (parseFloat(row[subTotalIdx]) || (rawPrice * rawQty))
      : (rawPrice * rawQty);
    const rawSp = (spIdx !== -1 && row[spIdx] !== undefined) ? row[spIdx] : '';

    if (!rawName && !rawPhone) continue;
    const normUpperName = rawName.toUpperCase();
    if (normUpperName === 'TOTAL' || normUpperName === 'CLIENT NAME' || normUpperName === 'CASH' || normUpperName === 'WALK IN' || normUpperName === 'WALK-IN') continue;

    if (filterCardiometabolicOnly) {
      const cls = classifyCardiometabolicMedication(rawItem, rawDesc);
      if (!cls.matched) {
        skippedNonChronicRows++;
        continue;
      }
      matchedRows++;
      const trackKey = rawPhone || normUpperName;
      if (cls.htn) htnKeys.add(trackKey);
      if (cls.lipid) lipidKeys.add(trackKey);
      if (cls.dm) dmKeys.add(trackKey);
    }

    if (rawCode && !detectedProductCode) detectedProductCode = rawCode;

    if (rawItem) {
      productCountMap[rawItem] = (productCountMap[rawItem] || 0) + 1;
    }

    const key = rawPhone || normUpperName;

    if (!customerMap.has(key)) {
      customerMap.set(key, {
        id: 'CUST_' + (customerMap.size + 1),
        name: rawName || 'Valued Customer',
        phone: rawPhone,
        totalQty: rawQty,
        totalSpent: rawSubTotal,
        lastDate: rawDate,
        firstDate: rawDate,
        salespersons: rawSp ? [rawSp] : [],
        history: [{
          date: rawDate,
          qty: rawQty,
          price: rawPrice,
          pack: rawDesc,
          sp: rawSp
        }]
      });
    } else {
      const existing = customerMap.get(key);
      existing.totalQty += rawQty;
      existing.totalSpent += rawSubTotal;
      if (rawDate) existing.lastDate = rawDate;
      if (rawSp && !existing.salespersons.includes(rawSp)) existing.salespersons.push(rawSp);
      existing.history.push({
        date: rawDate,
        qty: rawQty,
        price: rawPrice,
        pack: rawDesc,
        sp: rawSp
      });
    }
  }

  let dominantProduct = 'Promotional Product';
  let maxCount = 0;
  for (const [prod, count] of Object.entries(productCountMap)) {
    if (count > maxCount) {
      maxCount = count;
      dominantProduct = prod;
    }
  }

  const customers = Array.from(customerMap.values());
  return {
    productName: dominantProduct,
    productCode: detectedProductCode || (codeIdx !== -1 ? 'POS_EXTRACT' : ''),
    customers,
    phoneColumnMissing: phoneIdx === -1,
    filterStats: {
      filterCardiometabolicOnly,
      totalRowsScanned,
      matchedRows,
      skippedNonChronicRows,
      htnCustomers: htnKeys.size,
      lipidCustomers: lipidKeys.size,
      dmCustomers: dmKeys.size
    }
  };
}

function sanitizeCustomerForHealthScreeningPdpa(customer, idxFallback = 1) {
  const cleanPhone = cleanPhoneForWhatsApp(customer && customer.phone);
  return {
    id: (customer && customer.id) || ('SCR_' + Date.now() + '_' + idxFallback),
    name: (customer && customer.name ? String(customer.name).trim() : '') || 'Valued Customer',
    phone: cleanPhone || (customer && customer.phone ? String(customer.phone).trim() : ''),
    totalQty: 1,
    totalSpent: 0,
    lastDate: (customer && customer.lastDate) || '',
    firstDate: (customer && customer.firstDate) || '',
    salespersons: [],
    history: [] // PDPA 2010: Strip all prescription drug / product names before storing or cloud-syncing
  };
}

function importCustomersIntoActiveCampaign(incomingCustomers, options = {}) {
  if (!promoActiveCampaign || !Array.isArray(incomingCustomers)) {
    return { added: 0, skippedDuplicates: 0, total: 0 };
  }
  const replace = Boolean(options.replace);
  const stripClinical = promoActiveCampaign.campaignType === 'health_screening' || Boolean(options.stripClinical);
  const existingList = replace ? [] : (Array.isArray(promoActiveCampaign.customers) ? promoActiveCampaign.customers.slice() : []);

  const seenKeys = new Set();
  existingList.forEach(c => {
    const p = cleanPhoneForWhatsApp(c && c.phone);
    const k = p || String((c && c.name) || '').trim().toUpperCase();
    if (k) seenKeys.add(k);
  });

  let added = 0;
  let skippedDuplicates = 0;
  incomingCustomers.forEach((rawCust, idx) => {
    const cleanPhone = cleanPhoneForWhatsApp(rawCust && rawCust.phone);
    const nameKey = String((rawCust && rawCust.name) || '').trim().toUpperCase();
    const dedupKey = cleanPhone || nameKey;
    if (!dedupKey) return;
    if (seenKeys.has(dedupKey)) {
      skippedDuplicates++;
      return;
    }
    seenKeys.add(dedupKey);
    const entry = stripClinical
      ? sanitizeCustomerForHealthScreeningPdpa(rawCust, existingList.length + idx + 1)
      : {
          ...rawCust,
          id: rawCust.id || ('CUST_' + (existingList.length + idx + 1)),
          phone: cleanPhone || rawCust.phone || ''
        };
    entry.id = `${promoActiveCampaign.id === AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN.id ? 'AIR' : 'CUST'}_${existingList.length + 1}_${cleanPhone ? cleanPhone.slice(-4) : idx}`;
    existingList.push(entry);
    added++;
  });

  promoActiveCampaign.customers = existingList;
  if (promoActiveCampaign.isPreset) {
    promoPresetCustomerOverrides[promoActiveCampaign.id] = existingList;
    savePromoPresetCustomerOverrides();
  } else {
    saveCustomPromoCampaigns();
  }

  promoCurrentPage = 1;
  promoPreviewCustomerId = null;
  renderPromoBroadcastUI();
  return { added, skippedDuplicates, total: existingList.length };
}
window.importCustomersIntoActiveCampaign = importCustomersIntoActiveCampaign;

function handlePromoCsvFileInput(event) {
  const files = event.target.files ? Array.from(event.target.files) : [];
  if (files.length === 0) return;

  const mergeRadio = document.getElementById('promoCsvModeMergeActive');
  const shouldMergeIntoActive = Boolean(
    mergeRadio
      ? mergeRadio.checked
      : (promoActiveCampaign && promoActiveCampaign.campaignType === 'health_screening')
  );
  const chronicCheckbox = document.getElementById('promoCsvFilterChronicCheckbox');
  const filterCardiometabolicOnly = Boolean(
    chronicCheckbox
      ? chronicCheckbox.checked
      : (promoActiveCampaign && promoActiveCampaign.campaignType === 'health_screening')
  );

  const readFileAsText = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsText(file);
  });

  Promise.all(files.map(readFileAsText)).then((csvTexts) => {
    try {
      const combinedCustomers = [];
      let primaryParsed = null;
      let anyPhoneColumnPresent = false;
      let totalSkippedNonChronic = 0;
      let totalRowsScanned = 0;
      csvTexts.forEach(txt => {
        const parsed = parseCsvFileToCustomers(txt, { filterCardiometabolicOnly });
        if (!parsed.phoneColumnMissing) anyPhoneColumnPresent = true;
        if (parsed.filterStats) {
          totalSkippedNonChronic += parsed.filterStats.skippedNonChronicRows || 0;
          totalRowsScanned += parsed.filterStats.totalRowsScanned || 0;
        }
        if (!primaryParsed && parsed.customers.length > 0) primaryParsed = parsed;
        parsed.customers.forEach(c => combinedCustomers.push(c));
      });

      if (combinedCustomers.length === 0) {
        alert(
          filterCardiometabolicOnly
            ? 'No customers taking Anti-Hypertension, Dyslipidemia, or Diabetic medications were found in the selected CSV file(s).'
            : 'No valid customer records could be found in the selected CSV file(s).'
        );
        return;
      }

      if (!anyPhoneColumnPresent) {
        alert(
          `Found ${combinedCustomers.length} qualifying customers (from ${totalRowsScanned} rows), but this CSV does NOT contain a Phone Number column!\n\n` +
          `In your POS report export, please make sure "Recipient Contact" or "Client Mobile" is ticked (not just "Client Alternate Lookup"), then upload again so WhatsApp can send to their mobile numbers.`
        );
        return;
      }

      if (shouldMergeIntoActive && promoActiveCampaign) {
        const res = importCustomersIntoActiveCampaign(combinedCustomers, { replace: false });
        closeUploadCustomerCsvModal();
        const dupNote = res.skippedDuplicates > 0 ? ` · ${res.skippedDuplicates} duplicates merged` : '';
        const filterNote = filterCardiometabolicOnly ? ` · Filtered HTN/Lipid/DM only (${totalSkippedNonChronic} non-chronic rows skipped)` : '';
        showPromoToast(`Added ${res.added} unique customers into ${promoActiveCampaign.name}${dupNote}${filterNote}! Total: ${res.total}`);
        return;
      }

      const parsed = primaryParsed || { productName: 'New Campaign', productCode: '', customers: combinedCustomers };
      const campaignName = prompt('Enter a name for this Promotional Campaign:', parsed.productName || 'New Campaign');
      if (!campaignName) return;

      const isSheepPlacenta = /sheep\s*placenta/i.test(parsed.productName) || parsed.productCode === '120697';
      const isFlexsureGold = /flexsure\s*gold/i.test(parsed.productName) || String(parsed.productCode || '').startsWith('145848');
      const matchedPreset = isFlexsureGold
        ? FLEXSURE_GOLD_PRESET_CAMPAIGN
        : (isSheepPlacenta ? SHEEP_PLACENTA_PRESET_CAMPAIGN : null);

      const newCampaign = {
        id: 'camp_' + Date.now(),
        name: campaignName.trim(),
        productName: parsed.productName,
        productCode: parsed.productCode,
        isPreset: false,
        createdAt: new Date().toISOString(),
        ...(matchedPreset ? {
          defaultOfferDetails: matchedPreset.defaultOfferDetails,
          defaultOfferDetailsEn: matchedPreset.defaultOfferDetailsEn,
          defaultOfferDetailsBm: matchedPreset.defaultOfferDetailsBm,
          defaultOfferDetailsZh: matchedPreset.defaultOfferDetailsZh,
          defaultPromoPeriod: matchedPreset.defaultPromoPeriod,
          defaultPosterUrlBm: matchedPreset.defaultPosterUrlBm,
          defaultPosterNameBm: matchedPreset.defaultPosterNameBm,
          defaultPosterUrlZh: matchedPreset.defaultPosterUrlZh,
          defaultPosterNameZh: matchedPreset.defaultPosterNameZh
        } : {}),
        customers: combinedCustomers
      };

      promoCampaigns.push(newCampaign);
      saveCustomPromoCampaigns();
      closeUploadCustomerCsvModal();
      switchPromoCampaign(newCampaign.id);

      showPromoToast(`Successfully imported ${combinedCustomers.length} unique customers for ${newCampaign.name}!`);
    } catch (err) {
      alert('Failed to parse CSV: ' + err.message);
    } finally {
      try { if (event && event.target) event.target.value = ''; } catch (_) {}
    }
  }).catch((err) => {
    alert('Failed to read CSV file: ' + (err && err.message ? err.message : err));
  });
}
window.handlePromoCsvFileInput = handlePromoCsvFileInput;

function exportPromoCustomerListCsv() {
  if (!promoActiveCampaign) return;
  const customers = filterPromoCustomers();
  const campaignId = promoActiveCampaign.id;

  const headers = ['No', 'Customer Name', 'Phone Number', 'Phone Status', 'Total Units', 'Total Spent (RM)', 'Last Purchase Date', 'Broadcast Status', 'Sent Timestamp'];
  const rows = customers.map((c, idx) => {
    const st = getCustomerSentStatus(campaignId, c.id);
    const isSent = Boolean(st && st.sent);
    const val = validatePhoneNumber(c.phone);
    return [
      idx + 1,
      `"${(c.name || '').replace(/"/g, '""')}"`,
      `"${val.cleanPhone || c.phone || ''}"`,
      val.valid ? 'YES' : (val.isLandline ? 'LANDLINE' : 'INVALID'),
      c.totalQty || 1,
      (Number(c.totalSpent) || 0).toFixed(2),
      c.lastDate || '',
      isSent ? 'SENT' : 'PENDING',
      st && st.sentAt ? st.sentAt : ''
    ].join(',');
  });

  const csvString = [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PMG_Promo_${(promoActiveCampaign.productName || 'Offer').replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
window.exportPromoCustomerListCsv = exportPromoCustomerListCsv;

// ─── CROSS-COMPUTER SYNC (GOOGLE CLOUD + ONEDRIVE + JSON BACKUP/RESTORE) ─────
function _readPromoTombstonesRaw() {
  try {
    const raw = localStorage.getItem(PMG_PROMO_TOMBSTONES_KEY_V105);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}
  return {};
}

function _writePromoTombstonesRaw(map) {
  try {
    localStorage.setItem(PMG_PROMO_TOMBSTONES_KEY_V105, JSON.stringify(map || {}));
  } catch (_) {}
}

function _countSentRecords(progMap) {
  let n = 0;
  if (!progMap || typeof progMap !== 'object') return 0;
  Object.keys(progMap).forEach(campId => {
    const camp = progMap[campId];
    if (!camp || typeof camp !== 'object') return;
    Object.keys(camp).forEach(custId => {
      if (camp[custId] && camp[custId].sent) n++;
    });
  });
  return n;
}

function _hasUnsyncedLocalSent(localProg, remoteProg) {
  if (!localProg || typeof localProg !== 'object') return false;
  const rMap = (remoteProg && typeof remoteProg === 'object') ? remoteProg : {};
  for (const campId of Object.keys(localProg)) {
    const lCamp = localProg[campId];
    if (!lCamp || typeof lCamp !== 'object') continue;
    const rCamp = (rMap[campId] && typeof rMap[campId] === 'object') ? rMap[campId] : {};
    for (const custId of Object.keys(lCamp)) {
      const lItem = lCamp[custId];
      if (!lItem || !lItem.sent) continue;
      const rItem = rCamp[custId];
      if (!rItem || !rItem.sent) return true;
      const lTs = new Date(lItem.updatedAt || lItem.sentAt || 0).getTime() || 0;
      const rTs = new Date(rItem.updatedAt || rItem.sentAt || 0).getTime() || 0;
      if (lTs > rTs) return true;
    }
  }
  return false;
}

function mergePromoCloudData(cloudData) {
  if (!cloudData || typeof cloudData !== 'object') return false;
  let changed = false;

  // 1. Merge anti-resurrection tombstones (max timestamp wins per key)
  const localTombs = _readPromoTombstonesRaw();
  let tombsChanged = false;
  if (cloudData.tombstones && typeof cloudData.tombstones === 'object') {
    ['progress', 'campaignReset'].forEach(bucket => {
      const incBucket = cloudData.tombstones[bucket];
      if (!incBucket || typeof incBucket !== 'object') return;
      if (!localTombs[bucket] || typeof localTombs[bucket] !== 'object') localTombs[bucket] = {};
      Object.keys(incBucket).forEach(k => {
        const incIso = String(incBucket[k] || '');
        const incMs = incIso ? (new Date(incIso).getTime() || 0) : 0;
        const locMs = localTombs[bucket][k] ? (new Date(localTombs[bucket][k]).getTime() || 0) : 0;
        if (incMs > locMs) {
          localTombs[bucket][k] = incIso;
          tombsChanged = true;
        }
      });
    });
    if (tombsChanged) {
      _writePromoTombstonesRaw(localTombs);
      changed = true;
    }
  }
  const resetTombs = (localTombs.campaignReset && typeof localTombs.campaignReset === 'object') ? localTombs.campaignReset : {};
  const progTombs = (localTombs.progress && typeof localTombs.progress === 'object') ? localTombs.progress : {};

  // Sync in-memory promoCampaignResetMap
  Object.keys(resetTombs).forEach(cid => {
    const rMs = new Date(resetTombs[cid]).getTime() || 0;
    const mMs = promoCampaignResetMap[cid] ? (new Date(promoCampaignResetMap[cid]).getTime() || 0) : 0;
    if (rMs > mMs) promoCampaignResetMap[cid] = resetTombs[cid];
  });

  // 2. Apply campaignReset & progress unmark tombstones to local state first
  Object.keys(promoProgressMap || {}).forEach(campId => {
    const resetMs = resetTombs[campId] ? (new Date(resetTombs[campId]).getTime() || 0) : 0;
    const campObj = promoProgressMap[campId];
    if (!campObj || typeof campObj !== 'object') return;
    Object.keys(campObj).forEach(custId => {
      const item = campObj[custId];
      if (!item || !item.sent) return;
      const sentMs = new Date(item.updatedAt || item.sentAt || 0).getTime() || 0;
      const unmarkMs = progTombs[`${campId}::${custId}`] ? (new Date(progTombs[`${campId}::${custId}`]).getTime() || 0) : 0;
      if ((resetMs > 0 && resetMs >= sentMs) || (unmarkMs > 0 && unmarkMs >= sentMs)) {
        delete item.sent;
        delete item.sentAt;
        delete item.sentBy;
        delete item.notes;
        if (!item.langOverride) delete campObj[custId];
        changed = true;
      }
    });
  });

  // 3. CRDT merge cloudData.progressMap (zero clobbering across devices, respects tombstones)
  if (cloudData.progressMap && typeof cloudData.progressMap === 'object') {
    for (const campId in cloudData.progressMap) {
      const cloudCamp = cloudData.progressMap[campId];
      if (!cloudCamp || typeof cloudCamp !== 'object') continue;
      const resetMs = resetTombs[campId] ? (new Date(resetTombs[campId]).getTime() || 0) : 0;
      if (!promoProgressMap[campId]) promoProgressMap[campId] = {};
      for (const custId in cloudCamp) {
        const cloudItem = cloudCamp[custId];
        if (!cloudItem || typeof cloudItem !== 'object') continue;
        const localItem = promoProgressMap[campId][custId];
        const cloudMs = new Date(cloudItem.updatedAt || cloudItem.sentAt || 0).getTime() || 0;
        const localMs = localItem ? (new Date(localItem.updatedAt || localItem.sentAt || 0).getTime() || 0) : 0;
        const unmarkMs = progTombs[`${campId}::${custId}`] ? (new Date(progTombs[`${campId}::${custId}`]).getTime() || 0) : 0;

        // Ignore stale cloud 'sent' older than a reset or unmark tombstone
        if (cloudItem.sent && ((resetMs > 0 && resetMs >= cloudMs) || (unmarkMs > 0 && unmarkMs >= cloudMs))) {
          if (cloudItem.langOverride && (!localItem || !localItem.langOverride)) {
            promoProgressMap[campId][custId] = { ...(localItem || {}), langOverride: cloudItem.langOverride, updatedAt: cloudItem.updatedAt || new Date().toISOString() };
            changed = true;
          }
          continue;
        }

        if (!localItem) {
          promoProgressMap[campId][custId] = { ...cloudItem };
          changed = true;
        } else if (cloudMs > localMs) {
          const mergedEntry = { ...localItem, ...cloudItem };
          if (!mergedEntry.langOverride && localItem.langOverride) mergedEntry.langOverride = localItem.langOverride;
          promoProgressMap[campId][custId] = mergedEntry;
          changed = true;
        } else if (cloudItem.sent && !localItem.sent && unmarkMs === 0 && resetMs === 0) {
          promoProgressMap[campId][custId] = { ...localItem, ...cloudItem };
          changed = true;
        } else if (cloudItem.langOverride && !localItem.langOverride) {
          localItem.langOverride = cloudItem.langOverride;
          changed = true;
        }
      }
    }
  }

  // 4. Merge recentSendLog (shared daily anti-ban quota across PC & Phone)
  if (Array.isArray(cloudData.recentSendLog) && cloudData.recentSendLog.length > 0) {
    const existingKeys = new Set(
      (promoSendLog || []).map(x => `${x.ts || ''}_${x.phone || ''}_${x.campaignId || ''}`)
    );
    let logAdded = false;
    cloudData.recentSendLog.forEach(entry => {
      if (!entry || typeof entry !== 'object') return;
      const k = `${entry.ts || ''}_${entry.phone || ''}_${entry.campaignId || ''}`;
      if (!existingKeys.has(k)) {
        promoSendLog.push(entry);
        existingKeys.add(k);
        logAdded = true;
      }
    });
    if (logAdded) {
      promoSendLog.sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
      if (promoSendLog.length > 500) promoSendLog = promoSendLog.slice(-500);
      try { localStorage.setItem(STORAGE_PROMO_SEND_LOG, JSON.stringify(promoSendLog)); } catch (_) {}
      changed = true;
    }
  }

  // 5. Merge bookingConfigMap when local does not already have an entry
  if (cloudData.bookingConfigMap && typeof cloudData.bookingConfigMap === 'object') {
    let bookCfgChanged = false;
    Object.keys(cloudData.bookingConfigMap).forEach(cid => {
      if (cloudData.bookingConfigMap[cid] && !promoBookingConfigMap[cid]) {
        promoBookingConfigMap[cid] = cloudData.bookingConfigMap[cid];
        bookCfgChanged = true;
      }
    });
    if (bookCfgChanged) {
      savePromoBookingConfig();
      changed = true;
    }
  }

  if (cloudData.presetCustomerOverrides && typeof cloudData.presetCustomerOverrides === 'object') {
    for (const presetId in cloudData.presetCustomerOverrides) {
      const cloudList = cloudData.presetCustomerOverrides[presetId];
      if (!Array.isArray(cloudList) || cloudList.length === 0) continue;
      const localList = Array.isArray(promoPresetCustomerOverrides[presetId]) ? promoPresetCustomerOverrides[presetId] : [];
      const mergedMap = new Map();
      localList.forEach(c => {
        const k = cleanPhoneForWhatsApp(c && c.phone) || String((c && c.name) || '').toUpperCase();
        if (k) mergedMap.set(k, c);
      });
      let addedFromCloud = 0;
      cloudList.forEach(c => {
        const k = cleanPhoneForWhatsApp(c && c.phone) || String((c && c.name) || '').toUpperCase();
        if (k && !mergedMap.has(k)) {
          mergedMap.set(k, c);
          addedFromCloud++;
        }
      });
      if (addedFromCloud > 0 || localList.length === 0) {
        const merged = Array.from(mergedMap.values());
        promoPresetCustomerOverrides[presetId] = merged;
        const targetCamp = promoCampaigns.find(c => c && c.id === presetId);
        if (targetCamp) targetCamp.customers = merged;
        try { localStorage.setItem(STORAGE_PROMO_PRESET_CUSTOMERS, JSON.stringify(promoPresetCustomerOverrides)); } catch (_) {}
        changed = true;
      }
    }
  }

  if (Array.isArray(cloudData.customCampaigns)) {
    cloudData.customCampaigns.forEach(c => {
      if (c && c.id && !isPresetCampaignId(c.id)) {
        if (!promoCampaigns.some(existing => existing.id === c.id)) {
          promoCampaigns.push(c);
          changed = true;
        }
      }
    });
  }

  if (cloudData.composerState && typeof cloudData.composerState === 'object') {
    const cloudTs = cloudData.composerState._updatedAt || cloudData.lastUpdated || '';
    const localTs = promoComposerState._updatedAt || '';
    const cloudCampId = cloudData.composerState.campaignId || '';
    const activeCampId = (promoActiveCampaign && promoActiveCampaign.id) || promoComposerState.campaignId || '';
    const sameCampaign = !cloudCampId || !activeCampId || cloudCampId === activeCampId;
    if (sameCampaign && (!localTs || (cloudTs && cloudTs > localTs))) {
      const preservedPosterUrl = promoComposerState.posterUrl || '';
      const preservedPosterName = promoComposerState.posterFileName || '';
      const preservedPosterUrlBm = promoComposerState.posterUrlBm || '';
      const preservedPosterNameBm = promoComposerState.posterFileNameBm || '';
      const preservedPosterUrlZh = promoComposerState.posterUrlZh || '';
      const preservedPosterNameZh = promoComposerState.posterFileNameZh || '';
      promoComposerState = {
        ...promoComposerState,
        ...cloudData.composerState,
        posterUrl: preservedPosterUrl,
        posterFileName: preservedPosterName,
        posterUrlBm: preservedPosterUrlBm,
        posterFileNameBm: preservedPosterNameBm,
        posterUrlZh: preservedPosterUrlZh,
        posterFileNameZh: preservedPosterNameZh
      };
      upgradeLegacyCompactPromoFormatting(promoComposerState);
      if (
        (promoComposerState.campaignId === AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN.id || activeCampId === AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN.id) &&
        promoComposerState.language === 'bilingual' &&
        (!cloudTs || cloudTs < '2026-12-15T00:00:00.000Z')
      ) {
        promoComposerState.language = 'auto';
      }
      changed = true;
    }
  }

  return changed;
}

function buildPromoProgressCloudPayload() {
  const nowIso = new Date().toISOString();
  const cutoffMs = Date.now() - (7 * 24 * 60 * 60 * 1000);
  const rawTombs = _readPromoTombstonesRaw();
  const recentSendLog = (Array.isArray(promoSendLog) ? promoSendLog : [])
    .filter(x => x && (Number(x.ts) || 0) >= cutoffMs)
    .slice(-300)
    .map(x => ({
      date: x.date || '',
      ts: x.ts || 0,
      phone: x.phone || '',
      campaignId: x.campaignId || '',
      customerId: x.customerId || ''
    }));
  return {
    version: '3.0',
    lastUpdated: nowIso,
    updatedBy: getPromoCurrentStaffLabel(),
    branch: promoComposerState.branchName || 'Kota Sentosa',
    progressMap: promoProgressMap,
    tombstones: {
      progress: (rawTombs.progress && typeof rawTombs.progress === 'object') ? rawTombs.progress : {},
      campaignReset: (rawTombs.campaignReset && typeof rawTombs.campaignReset === 'object') ? rawTombs.campaignReset : {}
    },
    bookingConfigMap: promoBookingConfigMap,
    recentSendLog: recentSendLog,
    composerState: {
      campaignId: (promoActiveCampaign && promoActiveCampaign.id) || promoComposerState.campaignId || '',
      offerDetails: promoComposerState.offerDetails,
      offerDetailsEn: promoComposerState.offerDetailsEn,
      offerDetailsBm: promoComposerState.offerDetailsBm,
      offerDetailsZh: promoComposerState.offerDetailsZh,
      promoPeriod: promoComposerState.promoPeriod,
      shopPhone: promoComposerState.shopPhone,
      pharmacistPhone: promoComposerState.pharmacistPhone,
      pharmacistName: promoComposerState.pharmacistName,
      branchName: promoComposerState.branchName,
      templates: promoComposerState.templates,
      reuseWaTab: promoComposerState.reuseWaTab,
      _updatedAt: promoComposerState._updatedAt || nowIso
    }
  };
}

function buildPromoCloudPayload() {
  const nowIso = new Date().toISOString();
  const rawTombs = _readPromoTombstonesRaw();
  return {
    version: '2.3',
    lastUpdated: nowIso,
    updatedBy: getPromoCurrentStaffLabel(),
    branch: promoComposerState.branchName || 'Kota Sentosa',
    progressMap: promoProgressMap,
    tombstones: {
      progress: (rawTombs.progress && typeof rawTombs.progress === 'object') ? rawTombs.progress : {},
      campaignReset: (rawTombs.campaignReset && typeof rawTombs.campaignReset === 'object') ? rawTombs.campaignReset : {}
    },
    presetCustomerOverrides: promoPresetCustomerOverrides,
    composerState: {
      campaignId: (promoActiveCampaign && promoActiveCampaign.id) || promoComposerState.campaignId || '',
      offerDetails: promoComposerState.offerDetails,
      offerDetailsEn: promoComposerState.offerDetailsEn,
      offerDetailsBm: promoComposerState.offerDetailsBm,
      offerDetailsZh: promoComposerState.offerDetailsZh,
      promoPeriod: promoComposerState.promoPeriod,
      shopPhone: promoComposerState.shopPhone,
      pharmacistPhone: promoComposerState.pharmacistPhone,
      pharmacistName: promoComposerState.pharmacistName,
      branchName: promoComposerState.branchName,
      templates: promoComposerState.templates,
      reuseWaTab: promoComposerState.reuseWaTab,
      _updatedAt: promoComposerState._updatedAt || nowIso
    },
    customCampaigns: promoCampaigns.filter(c => !c.isPreset)
  };
}

function schedulePromoProgressCloudPush(delayMs = 800) {
  if (typeof window === 'undefined' || !PMG_PROMO_CLOUD_URL) return;
  if (promoProgressCloudPushTimer) clearTimeout(promoProgressCloudPushTimer);
  promoProgressCloudPushTimer = setTimeout(() => {
    pushPromoProgressToGoogleCloud(true).catch(() => {});
  }, delayMs);
}

function schedulePromoGoogleCloudPush() {
  if (typeof window === 'undefined' || !PMG_PROMO_CLOUD_URL) return;
  if (promoCloudPushTimer) clearTimeout(promoCloudPushTimer);
  promoCloudPushTimer = setTimeout(() => {
    pushPromoBroadcastToGoogleCloud(true).catch(() => {});
  }, 1500);
}

async function pullPromoProgressFromGoogleCloud(silent = true) {
  if (!PMG_PROMO_CLOUD_URL || typeof fetch !== 'function') {
    return { ok: false, found: false, changed: false, remoteSentCount: 0, remoteProgressMap: null };
  }
  try {
    const res = await fetch(`${PMG_PROMO_CLOUD_URL}?branch=${encodeURIComponent(PROMO_PROGRESS_CLOUD_VAULT_KEY)}&_t=${Date.now()}`);
    if (!res || !res.ok) return { ok: false, found: false, changed: false, remoteSentCount: 0, remoteProgressMap: null };
    const data = await res.json().catch(() => null);
    if (!data || !data.success || !data.schedule) {
      return { ok: true, found: false, changed: false, remoteSentCount: 0, remoteProgressMap: null };
    }
    const cloudData = data.schedule;
    const remoteProgressMap = (cloudData.progressMap && typeof cloudData.progressMap === 'object') ? cloudData.progressMap : {};
    const remoteSentCount = _countSentRecords(remoteProgressMap);
    const changed = mergePromoCloudData(cloudData);
    if (changed) {
      try {
        localStorage.setItem(STORAGE_PROMO_PROGRESS, JSON.stringify(promoProgressMap));
        localStorage.setItem(STORAGE_PROMO_COMPOSER, JSON.stringify(promoComposerState));
      } catch (_) {}
      renderPromoKpis();
      renderPromoCustomerTable();
      renderPromoBookingConfigCard();
      renderPromoAntiBanShieldUI();
    }
    promoGoogleCloudSynced = true;
    promoLastLivePollMs = Date.now();
    if (!silent) updateSyncBadgeState('SUCCESS');
    return { ok: true, found: true, changed, remoteSentCount, remoteProgressMap };
  } catch (err) {
    console.warn('[PMG Promo Progress Pull]', err && err.message ? err.message : err);
    return { ok: false, found: false, changed: false, remoteSentCount: 0, remoteProgressMap: null };
  }
}

async function pushPromoProgressToGoogleCloud(silent = true, options = {}) {
  if (!PMG_PROMO_CLOUD_URL || typeof fetch !== 'function') return false;
  try {
    // True read-merge-write unless doing an instant fire-and-forget mobile keepalive push
    if (!options || !options.skipPrePull) {
      await pullPromoProgressFromGoogleCloud(true).catch(() => null);
    }
    const payload = buildPromoProgressCloudPayload();
    const bodyObj = {
      branch: PROMO_PROGRESS_CLOUD_VAULT_KEY,
      schedule: payload,
      updatedBy: payload.updatedBy
    };
    const bodyStr = JSON.stringify(bodyObj);
    const fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: bodyStr,
      redirect: 'follow'
    };
    // Respect browser 64KB keepalive limit on mobile background switches
    if (options && options.keepalive && bodyStr.length < 55000) {
      fetchOpts.keepalive = true;
    }
    const res = await fetch(PMG_PROMO_CLOUD_URL, fetchOpts);
    if (!res || !res.ok) throw new Error(`HTTP ${res ? res.status : '0'}`);
    promoGoogleCloudSynced = true;
    if (!silent) updateSyncBadgeState('SUCCESS');
    return true;
  } catch (err) {
    console.warn('[PMG Promo Progress Push]', err && err.message ? err.message : err);
    if (!silent) updateSyncBadgeState('ERROR');
    return false;
  }
}

function bindPromoLiveProgressListeners() {
  if (promoLiveListenersBound || typeof window === 'undefined') return;
  promoLiveListenersBound = true;
  const throttledPull = () => {
    if (Date.now() - promoLastLivePollMs < 5000) return;
    pullPromoProgressFromGoogleCloud(true).catch(() => {});
    pullPromoOptOutsFromGoogleCloud(true).catch(() => {});
  };
  try {
    window.addEventListener('focus', throttledPull);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') throttledPull();
      });
    }
    if (!promoLivePollTimerId && typeof setInterval === 'function') {
      promoLivePollTimerId = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        throttledPull();
      }, 20000);
    }
  } catch (_) {}
}

async function pullPromoBroadcastFromGoogleCloud(silent = true) {
  if (!PMG_PROMO_CLOUD_URL) return false;
  if (!silent) updateSyncBadgeState('SYNCING');
  try {
    // 1. Pull lightweight dedicated progress vault FIRST (always <40KB, instant on phone & PC)
    const progressRes = await pullPromoProgressFromGoogleCloud(true).catch(() => ({ ok: false, found: false, changed: false, remoteSentCount: 0, remoteProgressMap: null }));
    let anyChanged = Boolean(progressRes && progressRes.changed);

    // 2. Also pull legacy/full broadcast vault for custom campaigns & imported customer overrides
    const res = await fetch(`${PMG_PROMO_CLOUD_URL}?branch=${encodeURIComponent(PROMO_CLOUD_VAULT_KEY)}&_t=${Date.now()}`);
    if (res && res.ok) {
      const data = await res.json().catch(() => null);
      let cloudData = (data && data.success && data.schedule) ? data.schedule : null;

      if (cloudData && cloudData.docId && !cloudData.progressMap) {
        let loadedDoc = null;
        try {
          const docRes = await fetch(`${PMG_PROMO_CLOUD_URL}?action=getApplicantDoc&docId=${encodeURIComponent(cloudData.docId)}`);
          if (docRes && docRes.ok) {
            const docJson = await docRes.json().catch(() => null);
            if (docJson && docJson.success && docJson.data) {
              loadedDoc = JSON.parse(docJson.data);
            }
          }
        } catch (_) {}

        // Fallback to native Drive_Blobs pointer (appId+field) if exact docId lookup hits Sheet read limit
        if (!loadedDoc) {
          try {
            const fbRes = await fetch(`${PMG_PROMO_CLOUD_URL}?action=getApplicantDoc&appId=PMG_PROMO_KS01&field=promo_vault`);
            if (fbRes && fbRes.ok) {
              const fbJson = await fbRes.json().catch(() => null);
              if (fbJson && fbJson.success && fbJson.data) {
                loadedDoc = JSON.parse(fbJson.data);
              }
            }
          } catch (_) {}
        }
        cloudData = loadedDoc;
      }

      if (cloudData) {
        const legacyChanged = mergePromoCloudData(cloudData);
        if (legacyChanged) anyChanged = true;
      }
    }

    promoGoogleCloudSynced = true;
    if (anyChanged) {
      try {
        localStorage.setItem(STORAGE_PROMO_PROGRESS, JSON.stringify(promoProgressMap));
        localStorage.setItem(STORAGE_PROMO_COMPOSER, JSON.stringify(promoComposerState));
        localStorage.setItem(STORAGE_PROMO_CAMPAIGNS, JSON.stringify(promoCampaigns.filter(c => !c.isPreset)));
      } catch (_) {}
      renderPromoBroadcastUI();
    }

    // 3. Auto-bootstrap: if PC 1 already has sent records missing from the fast progress vault, publish immediately!
    const localSentCount = _countSentRecords(promoProgressMap);
    if (localSentCount > 0 && (!progressRes.found || _hasUnsyncedLocalSent(promoProgressMap, progressRes.remoteProgressMap))) {
      await pushPromoProgressToGoogleCloud(true, { skipPrePull: true }).catch(() => false);
    }

    updateSyncBadgeState(silent ? 'IDLE' : 'SUCCESS');
    return true;
  } catch (err) {
    console.warn('[PMG Promo Google Cloud Pull]', err.message);
    if (!silent) updateSyncBadgeState('ERROR');
    return false;
  }
}

async function pushPromoBroadcastToGoogleCloud(silent = true) {
  if (!PMG_PROMO_CLOUD_URL) return false;
  try {
    const payload = buildPromoCloudPayload();
    const serialized = JSON.stringify(payload);
    let scheduleSlot = payload;

    if (serialized.length > 40000) {
      const uploadRes = await fetch(PMG_PROMO_CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          action: 'uploadApplicantDoc',
          appId: 'PMG_PROMO_KS01',
          doc: {
            field: 'promo_vault',
            name: 'promo_broadcast_master.json',
            type: 'application/json',
            data: serialized,
            size: serialized.length
          }
        }),
        redirect: 'follow'
      });
      const uploadJson = await uploadRes.json().catch(() => null);
      if (uploadJson && uploadJson.docId) {
        scheduleSlot = {
          version: '2.1',
          docId: uploadJson.docId,
          lastUpdated: payload.lastUpdated,
          updatedBy: payload.updatedBy,
          customCampaignCount: payload.customCampaigns.length
        };
      }
    }

    const res = await fetch(PMG_PROMO_CLOUD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        branch: PROMO_CLOUD_VAULT_KEY,
        schedule: scheduleSlot,
        updatedBy: payload.updatedBy
      }),
      redirect: 'follow'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    // Always also push to the lightweight live progress vault so phones & PC 2 sync instantaneously
    await pushPromoProgressToGoogleCloud(true, { skipPrePull: true }).catch(() => false);

    promoGoogleCloudSynced = true;
    updateSyncBadgeState(silent ? 'IDLE' : 'SUCCESS');
    return true;
  } catch (err) {
    console.warn('[PMG Promo Google Cloud Push]', err.message);
    if (!silent) updateSyncBadgeState('ERROR');
    return false;
  }
}

async function syncPromoBroadcastWithGoogleCloud(silent = false) {
  updateSyncBadgeState('SYNCING');
  await pullPromoOptOutsFromGoogleCloud(true).catch(() => false);
  await pullPromoProgressFromGoogleCloud(true).catch(() => false);
  const pulled = await pullPromoBroadcastFromGoogleCloud(true);
  await pushPromoProgressToGoogleCloud(true, { skipPrePull: true }).catch(() => false);
  const pushed = await pushPromoBroadcastToGoogleCloud(true);
  await pushPromoOptOutsToGoogleCloud(true).catch(() => false);
  await publishPromoBookingCatalogToCloud(true).catch(() => false);
  if (typeof window !== 'undefined' && window.pmgPromoBookings && typeof window.pmgPromoBookings.pullBookingsFromCloud === 'function') {
    await window.pmgPromoBookings.pullBookingsFromCloud(true).catch(() => false);
  }
  if (pulled || pushed) {
    updateSyncBadgeState('SUCCESS');
    if (!silent) {
      showPromoToast('✅ Cloud Sync Complete: Live sent progress, Bookings & Opt-Out registry synced across all PCs & Phones!');
    }
    setTimeout(() => updateSyncBadgeState('IDLE'), 3000);
    return true;
  }
  updateSyncBadgeState('ERROR');
  return false;
}
window.pushPromoBroadcastToGoogleCloud = pushPromoBroadcastToGoogleCloud;
window.pullPromoBroadcastFromGoogleCloud = pullPromoBroadcastFromGoogleCloud;
window.syncPromoBroadcastWithGoogleCloud = syncPromoBroadcastWithGoogleCloud;
window.syncPromoBroadcastWithCloud = syncPromoBroadcastWithGoogleCloud;
window.pushPromoProgressToGoogleCloud = pushPromoProgressToGoogleCloud;
window.pullPromoProgressFromGoogleCloud = pullPromoProgressFromGoogleCloud;
window.buildPromoProgressCloudPayload = buildPromoProgressCloudPayload;
window.mergePromoCloudData = mergePromoCloudData;

function updateSyncBadgeState(status = 'IDLE') {
  if (typeof document === 'undefined') return;
  const syncBtn = document.getElementById('promoCloudSyncBtn');
  const syncLabel = document.getElementById('promoCloudSyncLabel');
  if (!syncBtn || !syncLabel) return;

  const hasOneDrive = Boolean(window.pmgOneDriveSync && window.pmgOneDriveSync.rootHandle && window.pmgOneDriveSync.mode !== 'DISCONNECTED');

  if (status === 'SYNCING') {
    syncLabel.textContent = 'Syncing...';
    syncBtn.className = 'px-3 py-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-300 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer animate-pulse';
  } else if (status === 'SUCCESS') {
    syncLabel.textContent = hasOneDrive ? 'Cloud + OneDrive ✅' : 'Google Cloud Synced ✅';
    syncBtn.className = 'px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-300 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer';
  } else if (status === 'ERROR') {
    syncLabel.textContent = 'Cloud Sync Retry';
    syncBtn.className = 'px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer';
  } else if (hasOneDrive) {
    syncLabel.textContent = promoGoogleCloudSynced ? 'Cloud + OneDrive' : 'OneDrive Synced';
    syncBtn.className = 'px-3 py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-300 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer';
  } else {
    syncLabel.textContent = promoGoogleCloudSynced ? 'Google Cloud Synced' : 'Google Cloud Sync';
    syncBtn.className = 'px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-300 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer';
  }
}

async function checkOneDriveSyncStatusQuiet() {
  if (typeof window === 'undefined') return;
  updateSyncBadgeState('IDLE');
}

async function syncPromoBroadcastWithOneDrive() {
  updateSyncBadgeState('SYNCING');
  const googleSynced = await syncPromoBroadcastWithGoogleCloud(true);

  const hasOneDrive = Boolean(window.pmgOneDriveSync && window.pmgOneDriveSync.rootHandle && window.pmgOneDriveSync.mode !== 'DISCONNECTED');
  if (!hasOneDrive) {
    if (googleSynced) {
      updateSyncBadgeState('SUCCESS');
      showPromoToast('✅ Cloud Sync Complete: Campaign progress synced with Google Cloud!');
      setTimeout(() => updateSyncBadgeState('IDLE'), 3000);
    } else {
      updateSyncBadgeState('ERROR');
      showPromoToast('⚠️ Could not reach Google Cloud. Please check internet connection.');
    }
    return;
  }

  try {
    const branchFolder = window.pmgOneDriveSync.activeBranchFolder || 'KOTA SENTOSA';
    const dirHandle = await window.pmgOneDriveSync._getTargetBranchDirectoryHandle(branchFolder);
    if (!dirHandle) throw new Error('Could not access branch folder: ' + branchFolder);

    const nowIso = new Date().toISOString();
    let cloudData = null;

    try {
      const fh = await dirHandle.getFileHandle('promo_broadcast_master.json', { create: false });
      const f = await fh.getFile();
      const txt = await f.text();
      if (txt && txt.trim()) cloudData = JSON.parse(txt);
    } catch (_) {
      // File does not exist yet
    }

    if (cloudData) {
      mergePromoCloudData(cloudData);
    }

    const payload = buildPromoCloudPayload();
    payload.lastUpdated = nowIso;

    const outFh = await dirHandle.getFileHandle('promo_broadcast_master.json', { create: true });
    const writable = await outFh.createWritable();
    await writable.write(JSON.stringify(payload, null, 2));
    await writable.close();

    localStorage.setItem(STORAGE_PROMO_PROGRESS, JSON.stringify(promoProgressMap));
    await pushPromoBroadcastToGoogleCloud(true);
    renderPromoKpis();
    renderPromoCustomerTable();
    updateSyncBadgeState('SUCCESS');
    showPromoToast('✅ Cloud Sync Complete: Campaign progress synced across Google Cloud & OneDrive!');
    setTimeout(() => updateSyncBadgeState('IDLE'), 3000);
  } catch (err) {
    console.error('[PMG Promo Sync]', err);
    updateSyncBadgeState(googleSynced ? 'SUCCESS' : 'ERROR');
    showPromoToast(googleSynced ? '✅ Synced with Google Cloud (OneDrive skipped).' : ('Sync error: ' + err.message));
  }
}
window.syncPromoBroadcastWithOneDrive = syncPromoBroadcastWithOneDrive;

function exportPromoBroadcastJson() {
  const exportPayload = {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    campaigns: promoCampaigns,
    progressMap: promoProgressMap,
    composerState: promoComposerState
  };

  const jsonStr = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PMG_Promo_Broadcast_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showPromoToast('Campaign progress JSON exported successfully!');
}
window.exportPromoBroadcastJson = exportPromoBroadcastJson;

function triggerImportPromoJson() {
  const input = document.getElementById('promoJsonFileInput');
  if (input) input.click();
}
window.triggerImportPromoJson = triggerImportPromoJson;

function handleImportPromoJson(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (data && data.progressMap) {
        promoProgressMap = { ...promoProgressMap, ...data.progressMap };
        savePromoProgress();
      }
      if (data && Array.isArray(data.campaigns)) {
        data.campaigns.forEach(c => {
          if (c && c.id && !isPresetCampaignId(c.id)) {
            if (!promoCampaigns.some(existing => existing.id === c.id)) {
              promoCampaigns.push(c);
            }
          }
        });
        saveCustomPromoCampaigns();
      }
      if (data && data.composerState) {
        promoComposerState = { ...promoComposerState, ...data.composerState };
        savePromoComposerState();
      }

      renderPromoBroadcastUI();
      showPromoToast('✅ Campaign state & progress imported successfully from backup file!');
    } catch (err) {
      alert('Invalid backup JSON file: ' + err.message);
    }
  };
  reader.readAsText(file);
}
window.handleImportPromoJson = handleImportPromoJson;

// ─── PHASE 4: GOOGLE FLOW (@me AVATAR) VIDEO STUDIO & MINI MEMBER DAY ROI ────
const GOOGLE_FLOW_STUDIO_URL = 'https://flow.google.com/';
const PROMO_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];

function buildGoogleFlowAvatarPromptPack(opts = {}) {
  const hqScript = String(opts.hqScript || '').trim();
  const language = opts.language || 'Malaysian English';
  const clipCount = Math.max(3, Math.min(4, Number(opts.clipCount) || 3));
  const tone = opts.tone || 'Friendly Community Pharmacist';
  const productName = String(opts.productName || (typeof promoActiveCampaign !== 'undefined' && promoActiveCampaign?.productName) || 'PMG Pharmacy Featured Health Topic').trim();

  // Split HQ script into natural beats (preserving core story without robotic verbatim reading)
  const rawSentences = hqScript
    ? hqScript.split(/(?<=[。！？])|(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
    : [
        `Have you ever wondered how to get the best value from ${productName}?`,
        `At PMG Pharmacy Kota Sentosa, our pharmacist team recommends choosing clinically proven daily support that fits your routine.`,
        `Drop by PMG Pharmacy Kota Sentosa today for a free consultation, free blood glucose check, and download the Public Medicare App for member rewards!`
      ];

  const beats = [];
  const chunkSize = Math.max(1, Math.ceil(rawSentences.length / clipCount));
  for (let i = 0; i < clipCount; i++) {
    const slice = rawSentences.slice(i * chunkSize, (i + 1) * chunkSize).join(' ').trim();
    if (slice) beats.push(slice);
  }
  while (beats.length < clipCount) {
    beats.push(`Visit PMG Pharmacy Kota Sentosa today and download the Public Medicare App for exclusive member rewards and free blood glucose screening!`);
  }

  const shotFramings = [
    'Medium close-up at eye level, energetic warm smile, gentle hand gesture welcoming viewer',
    'Medium shot standing beside bright organized pharmacy supplement gondola, natural conversational posture',
    'Slightly tighter medium close-up, confident reassuring pharmacist tone, holding subtle focus gesture',
    'Warm closing medium shot at pharmacy consultation counter, inviting hand gesture toward camera'
  ];

  const clips = beats.map((line, idx) => {
    const num = String(idx + 1).padStart(3, '0');
    const framing = shotFramings[idx % shotFramings.length];
    return `CLIP ${num} (8s, 9:16 vertical): @me wearing a crisp white PMG community pharmacist coat with official lanyard over neat smart-casual attire, inside a bright, modern, clean community pharmacy (soft natural daylight, shallow depth of field, 1 person only, direct eye contact with camera). ${framing}. Spoken in natural ${language} (${tone} tone, no ad-libbing, clear lip-sync): "${line}"`;
  });

  const masterAgentPrompt = [
    `Create a ${clipCount}-clip 9:16 vertical TikTok/Reels pharmacist video series featuring @me as the consistent on-camera community pharmacist presenter.`,
    `LOCKED CONTINUITY RULES:`,
    `- Character: @me (exact face & voice likeness), wearing a crisp white pharmacist coat + lanyard in every clip.`,
    `- Setting: Bright, tidy modern Malaysian community pharmacy (PMG Pharmacy Kota Sentosa style), consistent warm daylight lighting.`,
    `- Style: Authentic ${tone}, natural Malaysian ${language} delivery, direct eye contact, NO ad-libbing outside the exact quoted lines.`,
    ``,
    `GENERATE THESE ${clipCount} SEQUENTIAL CLIPS IN ORDER:`,
    ...clips
  ].join('\n');

  const captions = {
    tiktok: `💊 Pharmacist Tip from PMG Pharmacy Kota Sentosa! ${productName}\n\nDrop by 7th Mile Kota Sentosa for a FREE Blood Glucose Check & personalized pharmacist advice! 🩺✨\n📲 Earn member points on Public Medicare App (iOS & Android)\n#PMGPharmacy #KotaSentosa #KuchingPharmacist #SarawakHealth #CommunityPharmacist #PharmacistTips`,
    xhs: `【古晋7哩 PMG药剂师干货分享】💊 ${productName}\n\n不用再盲目乱买！欢迎来 PMG Pharmacy Kota Sentosa 找我们的药剂师免费咨询，顺便享受【免费血糖检测】🩸\n📱 记得下载 Public Medicare App 累积积分与专属优惠券！\n#古晋药剂行 #KotaSentosa #PMGPharmacy #砂拉越生活 #药剂师推荐 #健康科普`,
    fbig: `🩺 Community Pharmacist Advice — PMG Pharmacy Kota Sentosa (7th Mile)\n\n${beats[0]}\n\nVisit us in-store for a complimentary Blood Glucose Check & download the Public Medicare App to earn points & vouchers!\n#PMGPharmacyKotaSentosa #Kuching #HealthTips #PublicMedicare`
  };

  return { masterAgentPrompt, clips, captions, language, clipCount, tone };
}

async function generateAiGoogleFlowVideoPack() {
  const hqScript = document.getElementById('flowHqScriptInput')?.value.trim() || '';
  const language = document.getElementById('flowLangSelect')?.value || 'Malaysian English';
  const clipCount = Number(document.getElementById('flowClipCountSelect')?.value || 3);
  const tone = document.getElementById('flowToneSelect')?.value || 'Friendly Community Pharmacist';
  const statusEl = document.getElementById('flowAiStatus');

  if (!hqScript) {
    showPromoToast('Paste HQ script or key talking points first!');
    return;
  }

  const apiKey = (typeof window.getGlobalGeminiKey === 'function' ? window.getGlobalGeminiKey() : '') ||
    (typeof localStorage !== 'undefined' ? (localStorage.getItem('pmg_gemini_key') || '') : '');

  // Always build deterministic fallback first so UI responds immediately even without Gemini key
  if (!apiKey) {
    const pack = buildGoogleFlowAvatarPromptPack({ hqScript, language, clipCount, tone });
    renderGoogleFlowOutputPack(pack);
    if (statusEl) statusEl.textContent = '✅ Generated Google Flow (@me) pack (instant mode — add Gemini API key in Hub for AI story rewriting).';
    return;
  }

  if (statusEl) statusEl.textContent = '✨ Adapting HQ story naturally with Gemini 3.5 Flash-Lite...';
  const prompt = `You are a friendly Malaysian community pharmacist (PMG Pharmacy Kota Sentosa, Kuching) creating a short ${clipCount * 8}-second vertical TikTok/Reels video.
Rewrite the HQ script below into EXACTLY ${clipCount} natural, spoken-word beats (15–22 words per beat so each fits an 8-second Google Flow @me avatar clip).
RULES:
1. Keep 100% of the core medical/product story accurate — DO NOT copy stiff corporate phrasing verbatim.
2. Language: ${language}. Tone: ${tone}.
3. End Beat ${clipCount} with a warm CTA to visit PMG Pharmacy Kota Sentosa or download Public Medicare App.
4. Return ONLY a JSON array of ${clipCount} strings (no markdown fences).

HQ SCRIPT:
${hqScript}`;

  for (const model of PROMO_GEMINI_MODELS) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.6, responseMimeType: 'application/json' }
        })
      });
      if (!res.ok) continue;
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = JSON.parse(rawText.replace(/```json|```/g, '').trim());
      if (Array.isArray(parsed) && parsed.length > 0) {
        const pack = buildGoogleFlowAvatarPromptPack({
          hqScript: parsed.join('\n'),
          language,
          clipCount: parsed.length,
          tone
        });
        renderGoogleFlowOutputPack(pack);
        if (statusEl) statusEl.textContent = `✅ Story adapted naturally via ${model} — ready for Google Flow (@me)!`;
        return;
      }
    } catch (_) {}
  }

  // Fallback if API unreachable
  const fallbackPack = buildGoogleFlowAvatarPromptPack({ hqScript, language, clipCount, tone });
  renderGoogleFlowOutputPack(fallbackPack);
  if (statusEl) statusEl.textContent = '✅ Generated Google Flow (@me) pack using local story splitter.';
}

function renderGoogleFlowOutputPack(pack) {
  const masterEl = document.getElementById('flowMasterPromptOutput');
  const captionsEl = document.getElementById('flowCaptionsOutput');
  const outputWrap = document.getElementById('flowOutputContainer');
  if (masterEl) masterEl.value = pack.masterAgentPrompt;
  if (captionsEl) {
    captionsEl.value = `=== TIKTOK ===\n${pack.captions.tiktok}\n\n=== XIAOHONGSHU (XHS) ===\n${pack.captions.xhs}\n\n=== FB / IG REELS ===\n${pack.captions.fbig}`;
  }
  if (outputWrap) outputWrap.classList.remove('hidden');
}

async function copyMasterPromptAndOpenGoogleFlow() {
  const masterEl = document.getElementById('flowMasterPromptOutput');
  const text = masterEl ? masterEl.value.trim() : '';
  if (!text) {
    showPromoToast('Generate your Google Flow (@me) prompt first!');
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showPromoToast('✅ Master @me Prompt copied! Paste into Google Flow Agent Mode.');
  } catch (_) {}
  window.open(GOOGLE_FLOW_STUDIO_URL, '_blank', 'noopener,noreferrer');
}

function calculateMiniMemberDayRoi(budgetRm, salesRm) {
  const b = Math.max(0, Number(budgetRm) || 0);
  const s = Math.max(0, Number(salesRm) || 0);
  const roi = b > 0 ? +(s / b).toFixed(2) : 0;
  const minSalesForExcellent = +(b * 2.50).toFixed(2);
  const gapRm = +(Math.max(0, minSalesForExcellent - s)).toFixed(2);
  return { budgetRm: b, salesRm: s, roi, minSalesForExcellent, gapRm, isExcellent: roi >= 2.50 };
}

function updateMiniMemberDayRoiUi(persistToVault = true) {
  const b = document.getElementById('mmdBudgetInput')?.value;
  const s = document.getElementById('mmdSalesInput')?.value;
  const out = document.getElementById('mmdRoiResultBox');
  if (!out) return;
  const r = calculateMiniMemberDayRoi(b, s);
  if (persistToVault && window.PmgFy2027Kpi && r.budgetRm > 0 && r.salesRm > 0) {
    window.PmgFy2027Kpi.saveFy2027VaultLocal({ miniMemberDayRoi: r.roi });
  }
  out.innerHTML = r.budgetRm > 0
    ? `<div class="flex flex-wrap items-center justify-between gap-2 text-xs">
         <span>Target Sales for <strong>2.50× Excellent ROI</strong>: <strong class="text-emerald-700">RM ${r.minSalesForExcellent.toLocaleString()}</strong></span>
         <span class="px-2 py-0.5 rounded-full font-black ${r.isExcellent ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">Current ROI: ${r.roi.toFixed(2)}× ${r.isExcellent ? '✅ Excellent (+5% Bonus)' : `(Need +RM ${r.gapRm.toLocaleString()})`}</span>
       </div>`
    : `<div class="text-xs text-slate-500">Enter your Mini Member Day promo budget to auto-calculate the exact sales needed for <strong>ROI ≥ 2.50× (+5% Bonus)</strong>.</div>`;
}

function loadVipMiniMemberDayTemplateIntoComposer() {
  const defs = (typeof window !== 'undefined' && window.FY2027_BRANCH_DEFAULTS) || {};
  const iosUrl = defs.medicareAppIosUrl || 'https://apps.apple.com/my/app/public-medicare/id6761357301';
  const andUrl = defs.medicareAppAndroidUrl || 'https://play.google.com/store/apps/details?id=com.pmg.publicmedicare';
  const prod = promoActiveCampaign?.productName || 'PMG Exclusive Member Day Bundles';
  const fullBrand = getFullBranchBrandName();
  promoComposerState.offerDetailsEn = `VIP Early-Bird Mini Member Day Pre-Order at ${fullBrand} for ${prod}! Reserve your high-value bundle early to enjoy member gifts, FREE Blood Glucose Check & double rewards on Public Medicare App (iOS: ${iosUrl} | Android: ${andUrl})`;
  promoComposerState.offerDetailsBm = `Tempahan Awal VIP Mini Member Day di ${fullBrand} untuk ${prod}! Tempah awal untuk hadiah ahli, Saringan Glukosa PERCUMA & ganjaran berganda di Public Medicare App (iOS: ${iosUrl} | Android: ${andUrl})`;
  promoComposerState.offerDetailsZh = `${fullBrand} VIP 会员日抢先预订特惠【${prod}】！提前预订锁定超值组合与会员赠品，到店更享【免费血糖检测】及 Public Medicare App 双倍积分奖励（iOS: ${iosUrl} | Android: ${andUrl}）`;
  savePromoComposerState();
  renderPromoComposer();
  showPromoToast('⚡ VIP Mini Member Day Pre-Order template loaded into WhatsApp Composer!');
}

function renderPromoFy2027GrowthStudio() {
  const host = document.getElementById('promoFy2027GrowthStudio');
  if (!host) return;
  if (host.dataset && host.dataset.rendered === '1') return; // preserve user-typed script/budget while toggling campaign table
  if (host.dataset) host.dataset.rendered = '1';

  const vipCount = (promoActiveCampaign?.customers || []).filter(c => (Number(c.totalQty) || 0) >= 2 || (Number(c.totalSpent) || 0) >= 200).length;

  host.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- 1. Google Flow (@me Avatar) Automated Video Studio -->
      <div class="bg-white rounded-2xl border border-indigo-200 shadow-sm overflow-hidden">
        <div class="px-5 py-3.5 bg-gradient-to-r from-indigo-950 via-purple-900 to-slate-900 text-white flex items-center justify-between gap-2">
          <div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-purple-400/20 text-purple-200 border border-purple-300/30">KPI #10 • Pharmacist On-Camera (≥4/mo)</span>
            <h3 class="text-sm font-black mt-1">🎬 Google Flow (<code>@me</code> Avatar) Automated Video Studio</h3>
          </div>
          <a href="${GOOGLE_FLOW_STUDIO_URL}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition whitespace-nowrap">
            Open Flow ↗
          </a>
        </div>
        <div class="p-4 space-y-3 text-xs">
          <p class="text-slate-600">Paste HQ's raw script or talking points below. Gemini adapts the story naturally (no robotic reading) and generates a <strong>1-click Google Flow Agent Master Prompt using your <code>@me</code> avatar</strong> + 9:16 TikTok/XHS/FB captions.</p>
          <textarea id="flowHqScriptInput" rows="3" placeholder="Paste HQ monthly video script, bullet points, or promo highlights here..." class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-indigo-400 outline-none"></textarea>
          <div class="grid grid-cols-3 gap-2">
            <select id="flowLangSelect" class="px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white">
              <option value="Malaysian English">Malaysian English</option>
              <option value="Mandarin (中文)">Mandarin (中文)</option>
              <option value="Bahasa Melayu">Bahasa Melayu</option>
              <option value="Bilingual English + Mandarin">Bilingual EN + 中文</option>
            </select>
            <select id="flowClipCountSelect" class="px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white">
              <option value="3">~24–30s (3 Clips)</option>
              <option value="4">~32–40s (4 Clips)</option>
            </select>
            <select id="flowToneSelect" class="px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white">
              <option value="Friendly Community Pharmacist">Friendly Pharmacist</option>
              <option value="Engaging Health Myth-Buster">Myth-Buster Hook</option>
              <option value="Clear Promo Deal Explainer">Promo Explainer</option>
            </select>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="generateAiGoogleFlowVideoPack()" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs transition cursor-pointer">
              ✨ Adapt Story &amp; Build @me Flow Prompt
            </button>
            <button type="button" onclick="copyMasterPromptAndOpenGoogleFlow()" class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer">
              🚀 Copy Master Prompt &amp; Open Google Flow
            </button>
          </div>
          <div id="flowAiStatus" class="text-[11px] font-semibold text-indigo-700"></div>
          <div id="flowOutputContainer" class="hidden space-y-2 pt-1">
            <label class="block text-[11px] font-extrabold text-slate-700">🤖 Google Flow Agent Master Prompt (Paste into flow.google.com Agent Mode):</label>
            <textarea id="flowMasterPromptOutput" rows="5" readonly class="w-full px-3 py-2 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px] border border-slate-800"></textarea>
            <label class="block text-[11px] font-extrabold text-slate-700">📝 Ready-to-Post Captions (TikTok / XHS / FB &amp; IG):</label>
            <textarea id="flowCaptionsOutput" rows="4" readonly class="w-full px-3 py-2 rounded-xl bg-slate-50 text-slate-800 text-[11px] border border-slate-200"></textarea>
          </div>
        </div>
      </div>

      <!-- 2. Mini Member Day 2.50x ROI Planner & VIP Pre-Order Engine -->
      <div class="bg-white rounded-2xl border border-emerald-200 shadow-sm overflow-hidden flex flex-col justify-between">
        <div>
          <div class="px-5 py-3.5 bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">KPI #19 • +5.0% Bonus (ROI ≥ 2.50×)</span>
            <h3 class="text-sm font-black mt-1">🎯 Mini Member Day 2.50× ROI &amp; VIP Pre-Order Engine</h3>
          </div>
          <div class="p-4 space-y-3 text-xs">
            <p class="text-slate-600">Lock in high-margin VIP pre-orders <em>before</em> Member Day starts so you guarantee <strong>ROI ≥ 2.50×</strong> (+5% total branch bonus).</p>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-slate-700 mb-1">Event Promo Budget (RM)</label>
                <input id="mmdBudgetInput" type="number" min="0" value="1000" oninput="updateMiniMemberDayRoiUi(true)" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold">
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">Projected / Actual Sales (RM)</label>
                <input id="mmdSalesInput" type="number" min="0" value="2500" oninput="updateMiniMemberDayRoiUi(true)" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold">
              </div>
            </div>
            <div id="mmdRoiResultBox" class="p-3 rounded-xl bg-emerald-50 border border-emerald-200"></div>
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div class="font-extrabold text-slate-900">👑 Detected Repeat VIP Buyers in Active List: <span class="text-emerald-700">${vipCount} VIPs</span></div>
                <div class="text-[11px] text-slate-500">Auto-loads tri-lingual VIP Pre-Order invite with Public Medicare iOS &amp; Android links into Composer above.</div>
              </div>
              <button type="button" onclick="loadVipMiniMemberDayTemplateIntoComposer()" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs transition cursor-pointer">
                ⚡ Load VIP Pre-Order Template
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  updateMiniMemberDayRoiUi(false);
}

// ─── ANTI-BAN PACING, OPT-OUT REGISTRY, AI VARIATIONS & SELF-OPT-OUT PORTAL ──
const ANTI_BAN_MODES = {
  warmup:   { label: 'Post-Ban Warm-Up (Safe)', dailyCap: 15, minSec: 40, maxSec: 65, batchEvery: 8 },
  standard: { label: 'Standard Safe Mode',      dailyCap: 30, minSec: 30, maxSec: 50, batchEvery: 10 },
  off:      { label: 'Manual (No Limit)',       dailyCap: 9999, minSec: 0, maxSec: 0, batchEvery: 0 }
};

function loadPromoAntiBanConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_ANTIBAN);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        promoAntiBanConfig = {
          enabled: parsed.enabled !== false,
          mode: ANTI_BAN_MODES[parsed.mode] ? parsed.mode : 'warmup',
          optOutFooterMode: ['link', 'text', 'off'].includes(parsed.optOutFooterMode) ? parsed.optOutFooterMode : 'link',
          aiVariations: Object.assign({ bm: [], zh: [], en: [], bilingual: [] }, parsed.aiVariations || {}),
          aiVariationsCampaignId: typeof parsed.aiVariationsCampaignId === 'string' ? parsed.aiVariationsCampaignId : '',
          aiVariationsByCampaign: (parsed.aiVariationsByCampaign && typeof parsed.aiVariationsByCampaign === 'object') ? parsed.aiVariationsByCampaign : {}
        };
      }
    }
  } catch (_) {}
  return promoAntiBanConfig;
}

function savePromoAntiBanConfig() {
  try {
    localStorage.setItem(STORAGE_PROMO_ANTIBAN, JSON.stringify(promoAntiBanConfig));
  } catch (_) {}
}

function loadPromoOptOuts() {
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_OPTOUTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        promoOptOutMap = parsed;
      }
    }
  } catch (_) {}
  return promoOptOutMap;
}

function savePromoOptOuts(pushCloud = true) {
  try {
    localStorage.setItem(STORAGE_PROMO_OPTOUTS, JSON.stringify(promoOptOutMap));
  } catch (_) {}
  if (pushCloud) {
    pushPromoOptOutsToGoogleCloud(true).catch(() => {});
    schedulePromoGoogleCloudPush();
  }
}

function normalizeOptOutNameKey(rawName) {
  const cleaned = String(rawName || '').trim().replace(/\s+/g, ' ').toUpperCase();
  return cleaned ? `NAME:${cleaned}` : '';
}

function normalizeOptOutKey(rawKey) {
  const s = String(rawKey || '').trim();
  if (!s) return '';
  if (/^NAME:/i.test(s)) {
    return normalizeOptOutNameKey(s.slice(5));
  }
  if (/^ID:/i.test(s)) {
    const idPart = s.slice(3).trim();
    return idPart ? `ID:${idPart}` : '';
  }
  return normalizeOptOutPhone(s);
}

function getCustomerOptOutKey(cust) {
  if (!cust || typeof cust !== 'object') return normalizeOptOutKey(cust);
  const cleanPhone = normalizeOptOutPhone(cust.phone);
  if (cleanPhone && cleanPhone.length >= 6) return cleanPhone;
  const nameKey = normalizeOptOutNameKey(cust.name);
  if (nameKey) return nameKey;
  const idStr = String(cust.id || '').trim();
  return idStr ? `ID:${idStr}` : '';
}

function isPhoneOptedOut(rawPhone) {
  const clean = normalizeOptOutKey(rawPhone);
  return Boolean(clean && promoOptOutMap && promoOptOutMap[clean]);
}

function getPhoneOptOutRecord(rawPhone) {
  const clean = normalizeOptOutKey(rawPhone);
  return (clean && promoOptOutMap && promoOptOutMap[clean]) ? promoOptOutMap[clean] : null;
}

function getCustomerOptOutRecord(cust) {
  if (!cust || !promoOptOutMap) return null;
  if (typeof cust !== 'object') return getPhoneOptOutRecord(cust);
  const cleanPhone = normalizeOptOutPhone(cust.phone);
  if (cleanPhone && promoOptOutMap[cleanPhone]) return promoOptOutMap[cleanPhone];
  const nameKey = normalizeOptOutNameKey(cust.name);
  if (nameKey && promoOptOutMap[nameKey]) return promoOptOutMap[nameKey];
  const idStr = String(cust.id || '').trim();
  if (idStr && promoOptOutMap[`ID:${idStr}`]) return promoOptOutMap[`ID:${idStr}`];
  return null;
}

function isCustomerOptedOut(cust) {
  return Boolean(getCustomerOptOutRecord(cust));
}

function setPhoneOptOut(rawPhone, shouldOptOut, meta = {}) {
  const key = normalizeOptOutKey(rawPhone);
  if (!key) return false;
  const isNameOrIdKey = /^NAME:|^ID:/i.test(key);
  if (shouldOptOut) {
    promoOptOutMap[key] = {
      key,
      phone: isNameOrIdKey ? '' : key,
      name: meta.name || (key.startsWith('NAME:') ? key.slice(5) : ''),
      optedOutAt: meta.optedOutAt || new Date().toISOString(),
      source: meta.source || 'staff_manual'
    };
  } else {
    delete promoOptOutMap[key];
  }
  savePromoOptOuts(meta.pushCloud !== false);
  return true;
}

function setCustomerOptOut(cust, shouldOptOut, meta = {}) {
  if (!cust) return false;
  if (typeof cust !== 'object') return setPhoneOptOut(cust, shouldOptOut, meta);

  const cleanPhone = normalizeOptOutPhone(cust.phone);
  const nameKey = normalizeOptOutNameKey(cust.name);
  const idKey = cust.id ? `ID:${String(cust.id).trim()}` : '';

  if (shouldOptOut) {
    const key = getCustomerOptOutKey(cust);
    if (!key) return false;
    promoOptOutMap[key] = {
      key,
      phone: (cleanPhone && cleanPhone.length >= 6) ? cleanPhone : '',
      name: meta.name || cust.name || '',
      optedOutAt: meta.optedOutAt || new Date().toISOString(),
      source: meta.source || 'staff_manual'
    };
  } else {
    let removed = false;
    [cleanPhone, nameKey, idKey].forEach(k => {
      if (k && Object.prototype.hasOwnProperty.call(promoOptOutMap, k)) {
        delete promoOptOutMap[k];
        removed = true;
      }
    });
    if (!removed) return false;
  }
  savePromoOptOuts(meta.pushCloud !== false);
  return true;
}

async function pullPromoOptOutsFromGoogleCloud(silent = true) {
  if (!PMG_PROMO_CLOUD_URL || typeof fetch !== 'function') return false;
  try {
    const res = await fetch(`${PMG_PROMO_CLOUD_URL}?branch=${encodeURIComponent(PROMO_OPTOUT_CLOUD_VAULT_KEY)}`);
    if (!res || !res.ok) return false;
    const data = await res.json().catch(() => null);
    const cloudObj = (data && data.success && data.schedule) ? data.schedule : null;
    const cloudPhones = cloudObj && (cloudObj.phones || cloudObj.optOutMap);
    if (cloudPhones && typeof cloudPhones === 'object') {
      let added = 0;
      Object.keys(cloudPhones).forEach(k => {
        const clean = normalizeOptOutKey(k);
        if (clean && cloudPhones[k] && !promoOptOutMap[clean]) {
          promoOptOutMap[clean] = Object.assign({ key: clean }, cloudPhones[k]);
          added++;
        }
      });
      if (added > 0) {
        savePromoOptOuts(false);
        renderPromoCustomerTable();
        renderPromoKpis();
        renderPromoAntiBanShieldUI();
        if (!silent) showPromoToast(`🔕 Synced ${added} new customer opt-out(s) from Google Cloud.`);
      }
      return true;
    }
    return false;
  } catch (err) {
    console.warn('[PMG Promo Opt-Out Pull]', err && err.message ? err.message : err);
    return false;
  }
}

async function pushPromoOptOutsToGoogleCloud(silent = true) {
  if (!PMG_PROMO_CLOUD_URL || typeof fetch !== 'function') return false;
  try {
    const payload = {
      version: '1.0',
      updatedAt: new Date().toISOString(),
      phones: promoOptOutMap
    };
    const res = await fetch(PMG_PROMO_CLOUD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        branch: PROMO_OPTOUT_CLOUD_VAULT_KEY,
        schedule: payload,
        updatedBy: (promoComposerState && promoComposerState.pharmacistName) || 'PMG Promo Opt-Out'
      }),
      redirect: 'follow'
    });
    return Boolean(res && res.ok);
  } catch (err) {
    if (!silent) console.warn('[PMG Promo Opt-Out Push]', err && err.message ? err.message : err);
    return false;
  }
}

function loadPromoSendLog() {
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_SEND_LOG);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) promoSendLog = parsed;
    }
  } catch (_) {}
  return promoSendLog;
}

function savePromoSendLog() {
  try {
    // Keep only last 14 days of send timestamps so storage stays tiny
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    promoSendLog = (promoSendLog || []).filter(entry => entry && Number(entry.ts) >= cutoff);
    localStorage.setItem(STORAGE_PROMO_SEND_LOG, JSON.stringify(promoSendLog));
  } catch (_) {}
}

function getTodayPromoSendStats(refDate = null) {
  const today = getPromoLocalDateStr(refDate);
  const modeKey = (promoAntiBanConfig && ANTI_BAN_MODES[promoAntiBanConfig.mode]) ? promoAntiBanConfig.mode : 'warmup';
  const cfg = ANTI_BAN_MODES[modeKey];
  const todayCount = (promoSendLog || []).filter(e => e && e.date === today).length;
  return {
    date: today,
    count: todayCount,
    dailyCap: cfg.dailyCap,
    mode: modeKey,
    modeLabel: cfg.label,
    remaining: Math.max(0, cfg.dailyCap - todayCount),
    batchEvery: cfg.batchEvery
  };
}

function getRemainingCooldownSeconds() {
  if (!promoCooldownUntil) return 0;
  const diff = Math.ceil((promoCooldownUntil - Date.now()) / 1000);
  return diff > 0 ? diff : 0;
}

function startPromoCooldownTimer(seconds) {
  if (promoCooldownTimer) {
    clearInterval(promoCooldownTimer);
    promoCooldownTimer = null;
  }
  if (!seconds || seconds <= 0) {
    promoCooldownUntil = 0;
    renderPromoAntiBanShieldUI();
    return;
  }
  promoCooldownUntil = Date.now() + seconds * 1000;
  renderPromoAntiBanShieldUI();
  promoCooldownTimer = setInterval(() => {
    const rem = getRemainingCooldownSeconds();
    if (rem <= 0) {
      promoCooldownUntil = 0;
      clearInterval(promoCooldownTimer);
      promoCooldownTimer = null;
    }
    renderPromoAntiBanShieldUI();
    if (promoActiveCampaign) {
      updateSendNextButton(promoActiveCampaign.customers || [], promoActiveCampaign.id);
    }
  }, 1000);
}

function checkAntiBanBeforeSend(cust) {
  const modeKey = (promoAntiBanConfig && ANTI_BAN_MODES[promoAntiBanConfig.mode]) ? promoAntiBanConfig.mode : 'warmup';
  if (modeKey === 'off') return true;

  const stats = getTodayPromoSendStats();
  if (stats.count >= stats.dailyCap) {
    const ok = typeof confirm === 'function'
      ? confirm(`🛡️ WhatsApp Anti-Ban Daily Safe Cap Reached (${stats.count} / ${stats.dailyCap} in ${stats.modeLabel})!\n\nSending more outbound promos today increases the risk of another 24-hour or 7-day WhatsApp restriction.\n\nClick Cancel to pause until tomorrow (Recommended), or OK to send to "${formatTitleCase(cust.name)}" anyway.`)
      : true;
    if (!ok) return false;
  }

  const remSec = getRemainingCooldownSeconds();
  if (remSec > 0) {
    const ok = typeof confirm === 'function'
      ? confirm(`⏳ Human-Pacing Cooldown Active (${remSec}s left)\n\nWaiting between sends prevents WhatsApp from flagging your number for fast bulk broadcasting.\n\nClick Cancel to wait ${remSec}s (Recommended), or OK to send immediately.`)
      : true;
    if (!ok) return false;
  }

  return true;
}

function recordPromoOutboundSend(customerId, cleanPhone, campaignId) {
  const today = getPromoLocalDateStr();
  promoSendLog.push({
    date: today,
    ts: Date.now(),
    customerId: customerId || '',
    phone: cleanPhone || '',
    campaignId: campaignId || ''
  });
  savePromoSendLog();

  const modeKey = (promoAntiBanConfig && ANTI_BAN_MODES[promoAntiBanConfig.mode]) ? promoAntiBanConfig.mode : 'warmup';
  const cfg = ANTI_BAN_MODES[modeKey];
  if (cfg.maxSec > 0) {
    const randSec = cfg.minSec + Math.floor(Math.random() * (cfg.maxSec - cfg.minSec + 1));
    startPromoCooldownTimer(randSec);
  }

  const stats = getTodayPromoSendStats();
  if (cfg.batchEvery > 0 && stats.count > 0 && stats.count % cfg.batchEvery === 0) {
    showPromoToast(`☕ Batch Safety Tip: You've sent ${stats.count} promos today. Take a 10–15 min break so WhatsApp sees natural human activity!`);
  }
}

function togglePromoDynamicAntiBan(checkbox) {
  promoAntiBanConfig.enabled = Boolean(checkbox && checkbox.checked);
  savePromoAntiBanConfig();
  renderPromoChatPreview();
  renderPromoAntiBanShieldUI();
  showPromoToast(promoAntiBanConfig.enabled
    ? '🛡️ Dynamic Anti-Ban Message Variations ENABLED (5 unique conversational styles + Spintax)'
    : 'Classic fixed template mode active');
}
window.togglePromoDynamicAntiBan = togglePromoDynamicAntiBan;

function setPromoAntiBanMode(mode) {
  if (!ANTI_BAN_MODES[mode]) return;
  promoAntiBanConfig.mode = mode;
  savePromoAntiBanConfig();
  if (mode === 'off') startPromoCooldownTimer(0);
  renderPromoAntiBanShieldUI();
  if (promoActiveCampaign) updateSendNextButton(promoActiveCampaign.customers || [], promoActiveCampaign.id);
  showPromoToast(`🛡️ Pacing mode set to: ${ANTI_BAN_MODES[mode].label}`);
}
window.setPromoAntiBanMode = setPromoAntiBanMode;

function setPromoOptOutFooterMode(mode) {
  if (!['link', 'text', 'off'].includes(mode)) return;
  promoAntiBanConfig.optOutFooterMode = mode;
  savePromoAntiBanConfig();
  if (mode === 'link') {
    prewarmUpcomingOptOutShortUrls(6);
  }
  renderPromoChatPreview();
  renderPromoAntiBanShieldUI();
}
window.setPromoOptOutFooterMode = setPromoOptOutFooterMode;

function toggleCustomerOptOutFromRow(customerId) {
  if (!promoActiveCampaign) return;
  const cust = (promoActiveCampaign.customers || []).find(c => c.id === customerId);
  if (!cust) return;
  const currentlyOut = isCustomerOptedOut(cust);
  const displayName = formatTitleCase(cust.name || cust.phone || 'Customer');
  if (currentlyOut) {
    const label = cust.phone ? `${displayName} (${cust.phone})` : `${displayName} (No phone)`;
    if (typeof confirm === 'function' && !confirm(`Re-enable promo messages for "${label}"?`)) {
      return;
    }
    setCustomerOptOut(cust, false);
    showPromoToast(`🔔 Re-enabled promos for ${displayName}`);
  } else {
    const ok = setCustomerOptOut(cust, true, { name: cust.name, source: 'staff_manual' });
    if (!ok) {
      showPromoToast(`⚠️ Unable to opt out ${displayName} — missing name and phone.`);
      return;
    }
    const cleanPhone = normalizeOptOutPhone(cust.phone);
    if (cleanPhone && cleanPhone.length >= 6) {
      const effLang = getCustomerEffectiveLanguage(cust);
      const politeReply = effLang === 'zh'
        ? `好的 ${displayName}，我们已经帮您取消促销通知了，之后不会再打扰您。平时有任何健康或用药问题随时欢迎联系我们，祝您健康顺心！`
        : `Baik ${displayName}, kami telah mengeluarkan nombor anda daripada senarai info promosi kami. Jika perlukan nasihat farmasis bila-bila masa, boleh hubungi kami ya. Terima kasih!`;
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(politeReply).catch(() => {});
      }
      showPromoToast(`🔕 ${displayName} opted out across ALL campaigns & PCs! Polite confirmation reply copied to clipboard.`);
    } else {
      showPromoToast(`🔕 ${displayName} added to Opt-Out list (No phone / Name block — synced across ALL campaigns & PCs).`);
    }
  }
  renderPromoCustomerTable();
  renderPromoKpis();
  renderPromoAntiBanShieldUI();
  renderPromoOptOutManagerList();
}
window.toggleCustomerOptOutFromRow = toggleCustomerOptOutFromRow;

function renderPromoAntiBanShieldUI() {
  if (typeof document === 'undefined') return;
  const stats = getTodayPromoSendStats();
  const remSec = getRemainingCooldownSeconds();
  const optOutCount = Object.keys(promoOptOutMap || {}).length;

  const dynCb = document.getElementById('promoAntiBanDynamicToggle');
  if (dynCb) dynCb.checked = Boolean(promoAntiBanConfig.enabled);

  const modeSel = document.getElementById('promoAntiBanModeSelect');
  if (modeSel && modeSel.value !== promoAntiBanConfig.mode) modeSel.value = promoAntiBanConfig.mode;

  const footerSel = document.getElementById('promoOptOutFooterSelect');
  if (footerSel && footerSel.value !== promoAntiBanConfig.optOutFooterMode) footerSel.value = promoAntiBanConfig.optOutFooterMode;

  const quotaBadge = document.getElementById('promoAntiBanQuotaBadge');
  if (quotaBadge) {
    if (stats.mode === 'off') {
      quotaBadge.textContent = `Today: ${stats.count} sent (Manual Mode)`;
      quotaBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300';
    } else if (stats.count >= stats.dailyCap) {
      quotaBadge.textContent = `⚠️ Today: ${stats.count} / ${stats.dailyCap} Cap Reached`;
      quotaBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300';
    } else if (stats.count >= Math.floor(stats.dailyCap * 0.75)) {
      quotaBadge.textContent = `🟡 Today: ${stats.count} / ${stats.dailyCap} Safe Quota`;
      quotaBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300';
    } else {
      quotaBadge.textContent = `🟢 Today: ${stats.count} / ${stats.dailyCap} Safe Quota`;
      quotaBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300';
    }
  }

  const cooldownBadge = document.getElementById('promoAntiBanCooldownBadge');
  if (cooldownBadge) {
    if (remSec > 0) {
      cooldownBadge.textContent = `⏳ Cooldown: ${remSec}s`;
      cooldownBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 animate-pulse';
      cooldownBadge.classList.remove('hidden');
    } else {
      cooldownBadge.textContent = '✅ Ready to Send';
      cooldownBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200';
      cooldownBadge.classList.remove('hidden');
    }
  }

  const optOutCountEl = document.getElementById('promoOptOutCountBadge');
  if (optOutCountEl) optOutCountEl.textContent = String(optOutCount);

  const aiBadge = document.getElementById('promoAiVariationsBadge');
  if (aiBadge) {
    const activeCampId = (promoActiveCampaign && promoActiveCampaign.id) || '';
    const bmArr = getCampaignAiVariations(activeCampId, 'bm') || [];
    const zhArr = getCampaignAiVariations(activeCampId, 'zh') || [];
    const bmN = bmArr.length;
    const zhN = zhArr.length;
    if (bmN > 0 || zhN > 0) {
      aiBadge.textContent = `✨ AI Pack Active (${bmN} BM · ${zhN} 华语)`;
      aiBadge.classList.remove('hidden');
    } else {
      aiBadge.classList.add('hidden');
    }
  }
}

function openPromoOptOutManagerModal() {
  const modal = document.getElementById('promoOptOutManagerModal');
  if (!modal) return;
  renderPromoOptOutManagerList();
  modal.classList.remove('hidden');
}
window.openPromoOptOutManagerModal = openPromoOptOutManagerModal;

function closePromoOptOutManagerModal() {
  const modal = document.getElementById('promoOptOutManagerModal');
  if (modal) modal.classList.add('hidden');
}
window.closePromoOptOutManagerModal = closePromoOptOutManagerModal;

function renderPromoOptOutManagerList() {
  const listEl = document.getElementById('promoOptOutManagerList');
  if (!listEl) return;
  const entries = Object.entries(promoOptOutMap || {})
    .filter(([, rec]) => rec && typeof rec === 'object')
    .sort(([, a], [, b]) => String(b.optedOutAt || '').localeCompare(String(a.optedOutAt || '')));
  if (entries.length === 0) {
    listEl.innerHTML = '<p class="text-xs text-gray-400 italic py-4 text-center">No opted-out numbers yet. When any customer taps their 1-click Opt-Out link or staff marks a row Opt-Out, they appear here automatically.</p>';
    return;
  }
  listEl.innerHTML = entries.map(([mapKey, rec]) => {
    const keyToRemove = rec.key || mapKey || rec.phone || '';
    const encodedKey = encodeURIComponent(keyToRemove);
    const hasPhone = Boolean(rec.phone && String(rec.phone).trim());
    const safePhone = escHtml(rec.phone || '');
    const displayName = rec.name ? escHtml(formatTitleCase(rec.name)) : (mapKey.startsWith('NAME:') ? escHtml(formatTitleCase(mapKey.slice(5))) : '');
    const srcBadge = rec.source === 'customer_self_link'
      ? '<span class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">Auto Self-Link</span>'
      : (!hasPhone
        ? '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">No Phone / Name Block</span>'
        : '<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">Manual STOP</span>');
    const dt = rec.optedOutAt ? new Date(rec.optedOutAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    return `
      <div class="flex items-center justify-between gap-2 p-2.5 bg-rose-50/50 border border-rose-200 rounded-xl text-xs">
        <div class="min-w-0">
          <div class="font-bold text-gray-900 ${hasPhone ? 'font-mono' : 'font-sans'} flex items-center gap-1.5 flex-wrap">
            ${hasPhone
              ? `<span>${safePhone}</span>${displayName ? `<span class="font-sans text-gray-600 font-semibold">(${displayName})</span>` : ''}`
              : `<span>${displayName || escHtml(mapKey)}</span>`
            }
            ${srcBadge}
          </div>
          <div class="text-[10px] text-gray-400">Opted out: ${dt || 'Recorded'}</div>
        </div>
        <button type="button" onclick="removePhoneFromOptOutModal(decodeURIComponent('${encodedKey}'))"
          class="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 text-[11px] font-bold cursor-pointer shrink-0">
          Re-enable
        </button>
      </div>`;
  }).join('');
}

function addManualPhoneToOptOutModal() {
  const inp = document.getElementById('promoOptOutManualPhoneInput');
  const nameInp = document.getElementById('promoOptOutManualNameInput');
  if (!inp) return;
  const raw = (inp.value || '').trim();
  const clean = normalizeOptOutPhone(raw);
  if (!clean || clean.length < 9) {
    alert('Please enter a valid Malaysian mobile number (e.g. 012-8889999 or 60128889999).');
    return;
  }
  setPhoneOptOut(clean, true, { name: (nameInp && nameInp.value.trim()) || '', source: 'staff_manual' });
  inp.value = '';
  if (nameInp) nameInp.value = '';
  renderPromoOptOutManagerList();
  renderPromoCustomerTable();
  renderPromoKpis();
  renderPromoAntiBanShieldUI();
  showPromoToast(`🔕 ${clean} added to Do-Not-Send Opt-Out list (synced to Cloud).`);
}
window.addManualPhoneToOptOutModal = addManualPhoneToOptOutModal;

function removePhoneFromOptOutModal(phoneOrKey) {
  const rec = getPhoneOptOutRecord(phoneOrKey);
  setPhoneOptOut(phoneOrKey, false);
  renderPromoOptOutManagerList();
  renderPromoCustomerTable();
  renderPromoKpis();
  renderPromoAntiBanShieldUI();
  const label = (rec && (rec.phone || (rec.name && formatTitleCase(rec.name)))) || phoneOrKey;
  showPromoToast(`🔔 Re-enabled ${label} for future promos.`);
}
window.removePhoneFromOptOutModal = removePhoneFromOptOutModal;

// ─── OPTIONAL 1-CLICK AI NATURAL VARIATIONS (GEMINI 3.5 FLASH LITE) ──────────
function normalizeAiVariantTemplate(rawTpl, langKey, includeBooking) {
  let tpl = String(rawTpl || '').trim();
  if (!tpl) return tpl;
  const hasBrand = /pmg\s+pharmacy\s*\{branch\}/i.test(tpl) || /pmg\s+pharmacy\s+kota\s+sentosa/i.test(tpl);
  if (!hasBrand) {
    const header = langKey === 'zh'
      ? '🏥 *PMG Pharmacy {branch}（PMG 药剂行）*'
      : '🏥 *PMG Pharmacy {branch}*';
    tpl = `${header}\n\n${tpl}`;
  }
  if (includeBooking && !tpl.includes('{booking_link}') && !tpl.includes('{booking_cta}')) {
    const ctaLine = langKey === 'zh'
      ? '🛒 *在线预订 / 保留存货（PMG Pharmacy {branch}）：*\n👉 {booking_link}'
      : '🛒 *Tempah / Simpan Stok Online (PMG Pharmacy {branch}):*\n👉 {booking_link}';
    tpl = `${tpl}\n\n${ctaLine}`;
  }
  return tpl;
}

async function generateAiAntiBanVariations() {
  const key = (typeof window !== 'undefined' && typeof window.getGlobalGeminiKey === 'function')
    ? window.getGlobalGeminiKey()
    : (localStorage.getItem('pmg_gemini_key') || '').trim();
  if (!key) {
    alert('Please enter your Gemini API Key in the main PMG Hub header first to generate AI variations (note: 8 built-in Anti-Ban variations already work automatically without an API key!).');
    return;
  }
  if (!promoActiveCampaign) return;
  const campaignId = promoActiveCampaign.id || '';
  const btn = document.getElementById('promoGenerateAiVarBtn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generating 10× AI Variations…';
  }
  const product = promoActiveCampaign.productName || 'Product';
  const fullBrand = getFullBranchBrandName();
  const includeBooking = Boolean(promoActiveCampaign.campaignType === 'health_screening' || isCampaignBookingEnabled(promoActiveCampaign));
  const batchSalt = Date.now();
  const prompt = `You are a friendly community pharmacist at ${fullBrand}, Sarawak. (Batch ID: ${batchSalt})
Rewrite the following promotional offer into 10 genuinely DIFFERENT, natural, warm 1-to-1 WhatsApp messages in Bahasa Malaysia (bm) AND 10 in Mandarin Chinese (zh) so WhatsApp does not flag them as repetitive mass broadcasts.
Vary openings, sentence structure, benefit emphasis, length (some concise, some warm), and closing questions across all 10 versions!
Rules:
- MUST explicitly introduce us as "PMG Pharmacy {branch}" (which resolves to "${fullBrand}") in EVERY message!
- Keep placeholders EXACTLY intact: {name}, {product}, {offer_details}, {promo_period}, {branch}, {contact}${includeBooking ? ', {booking_link}' : ''}
${includeBooking ? '- MUST include a short, clear online booking call-to-action with {booking_link} in EVERY message!' : ''}
- Use clean blank lines between paragraphs (never a compact wall of text)
- Avoid spammy ALL-CAPS buzzwords; sound like a caring local Sarawak pharmacist checking in
- End each with a natural 2-way question inviting a reply
- Product: ${product}
- Promo Date: ${promoComposerState.promoPeriod || promoActiveCampaign.defaultPromoPeriod || ''}
- Offer BM: ${promoComposerState.offerDetailsBm || promoComposerState.offerDetails || ''}
- Offer ZH: ${promoComposerState.offerDetailsZh || promoComposerState.offerDetails || ''}
Return STRICT JSON only: {"bm":["...10 items..."],"zh":["...10 items..."]}`;

  const models = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  let parsed = null;
  for (const model of models) {
    try {
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.92, responseMimeType: 'application/json' }
        })
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const candidate = JSON.parse(cleanJson);
      if (candidate && Array.isArray(candidate.bm) && candidate.bm.length >= 3) {
        parsed = candidate;
        break;
      }
    } catch (_) {}
  }

  if (btn) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> <span>✨ AI 10× Variations</span>';
  }

  if (parsed) {
    // Auto-patch brand & booking link (never discard valid {name} variants)
    const cleanBm = parsed.bm
      .filter(s => typeof s === 'string' && s.includes('{name}'))
      .map(s => normalizeAiVariantTemplate(s, 'bm', includeBooking));
    const cleanZh = Array.isArray(parsed.zh)
      ? parsed.zh
          .filter(s => typeof s === 'string' && s.includes('{name}'))
          .map(s => normalizeAiVariantTemplate(s, 'zh', includeBooking))
      : [];
    const pack = {
      bm: cleanBm,
      zh: cleanZh,
      en: [],
      bilingual: [],
      generatedAt: new Date().toISOString()
    };
    if (!promoAntiBanConfig.aiVariationsByCampaign || typeof promoAntiBanConfig.aiVariationsByCampaign !== 'object') {
      promoAntiBanConfig.aiVariationsByCampaign = {};
    }
    if (campaignId) {
      promoAntiBanConfig.aiVariationsByCampaign[campaignId] = pack;
    }
    promoAntiBanConfig.aiVariationsCampaignId = campaignId;
    promoAntiBanConfig.aiVariations = {
      ...promoAntiBanConfig.aiVariations,
      bm: cleanBm,
      zh: cleanZh
    };
    promoAntiBanConfig.enabled = true;
    savePromoAntiBanConfig();
    renderPromoAntiBanShieldUI();
    renderPromoChatPreview();
    showPromoToast(`✨ Generated ${cleanBm.length} BM + ${cleanZh.length} 华语 unique AI pharmacist variations for this campaign!`);
  } else {
    showPromoToast('Could not reach Gemini AI right now — 8 built-in Anti-Ban variations remain active.');
  }
}
window.generateAiAntiBanVariations = generateAiAntiBanVariations;

async function rewriteSingleCustomerMessageWithAi(customerId) {
  const key = (typeof window !== 'undefined' && typeof window.getGlobalGeminiKey === 'function')
    ? window.getGlobalGeminiKey()
    : (localStorage.getItem('pmg_gemini_key') || '').trim();
  if (!key) {
    alert('Please enter your Gemini API Key in the main PMG Hub header first to rewrite a single message with AI (note: 8 built-in Anti-Ban variations already work automatically!).');
    return null;
  }
  if (!promoActiveCampaign) return null;
  const customers = promoActiveCampaign.customers || [];
  const targetId = customerId || promoPreviewCustomerId || (customers[0] && customers[0].id);
  const cust = customers.find(c => c.id === targetId);
  if (!cust) return null;

  const btn = typeof document !== 'undefined' ? document.getElementById('promoPreviewAiRewriteBtn') : null;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Rewriting…';
  }

  const effLang = getCustomerEffectiveLanguage(cust);
  const langKey = (effLang === 'zh' || effLang === 'en' || effLang === 'bilingual') ? effLang : 'bm';
  const langLabel = effLang === 'zh' ? 'Mandarin Chinese (Simplified)' : (effLang === 'en' ? 'English' : 'Bahasa Malaysia');
  const fullBrand = getFullBranchBrandName();
  const cleanBranch = getCleanBranchShortName();
  const isHealthScreening = Boolean(promoActiveCampaign && promoActiveCampaign.campaignType === 'health_screening');
  const bookingEnabled = isHealthScreening || isCampaignBookingEnabled(promoActiveCampaign);
  const rawBookingUrl = bookingEnabled ? buildCampaignPromoBookingUrl(promoActiveCampaign) : '';
  const bookingLink = bookingEnabled ? getCampaignPromoBookingShortUrl(promoActiveCampaign) : '';

  const baseMsg = generatePersonalizedMessage(cust, { omitOptOutFooter: true, ignoreSingleRewrite: true });
  const prompt = `You are a caring community pharmacist at ${fullBrand}, Sarawak.
Rewrite the following WhatsApp message into ONE completely fresh, natural, warm 1-to-1 message in ${langLabel} for customer "${formatTitleCase(cust.name)}".
Rules:
- MUST explicitly mention "${fullBrand}" clearly so the customer knows who is messaging
${bookingEnabled && bookingLink ? `- MUST keep this exact booking link verbatim: ${bookingLink}` : ''}
- Keep EVERY factual detail exact (product name, price, discount/savings, promo date, branch name "${fullBrand}", phone numbers)
- Do NOT include an unsubscribe/opt-out link (the app appends it automatically)
- Do NOT invent new offers or medical claims
- Use clean blank lines and end with a friendly 2-way question inviting a reply
- Output ONLY the final WhatsApp message text (no quotes, no explanations).

Original message:
${baseMsg}`;

  const models = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  let rewritten = '';
  for (const model of models) {
    try {
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.9 }
        })
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      const rawText = (data?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      if (rawText && rawText.length >= 25) {
        rewritten = rawText;
        break;
      }
    } catch (_) {}
  }

  if (btn) {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> <span>AI Rewrite</span>';
  }

  if (rewritten) {
    rewritten = ensurePromoMessageBrandAndBooking(rewritten, {
      langKey, fullBrand, cleanBranch, bookingEnabled, bookingLink, rawBookingUrl, isHealthScreening
    });
    const rewriteKey = `${promoActiveCampaign.id || ''}::${cust.id}`;
    promoCustomerAiRewriteMap[rewriteKey] = rewritten;
    promoPreviewCustomerId = cust.id;
    renderPromoChatPreview();
    showPromoToast(`✨ Created bespoke AI message for ${formatTitleCase(cust.name)}!`);
    return rewritten;
  }
  showPromoToast('Could not reach Gemini AI right now — keeping active anti-ban variation.');
  return null;
}
window.rewriteSingleCustomerMessageWithAi = rewriteSingleCustomerMessageWithAi;

function clearAiAntiBanVariations() {
  const campaignId = (promoActiveCampaign && promoActiveCampaign.id) || '';
  if (campaignId && promoAntiBanConfig.aiVariationsByCampaign && promoAntiBanConfig.aiVariationsByCampaign[campaignId]) {
    delete promoAntiBanConfig.aiVariationsByCampaign[campaignId];
  }
  if (!promoAntiBanConfig.aiVariationsCampaignId || promoAntiBanConfig.aiVariationsCampaignId === campaignId) {
    promoAntiBanConfig.aiVariations = { bm: [], zh: [], en: [], bilingual: [] };
    promoAntiBanConfig.aiVariationsCampaignId = '';
  }
  savePromoAntiBanConfig();
  renderPromoAntiBanShieldUI();
  renderPromoChatPreview();
  showPromoToast('Switched back to built-in 8× pharmacist anti-ban variations.');
}
window.clearAiAntiBanVariations = clearAiAntiBanVariations;

// ─── PUBLIC TRILINGUAL CUSTOMER SELF-OPT-OUT PORTAL (?u=<token>) ─────────────
let _activeSelfOptOutPhone = '';

function initCustomerOptOutPortal(token) {
  const decodedPhone = decodeOptOutToken(token);
  _activeSelfOptOutPhone = decodedPhone;

  if (typeof document !== 'undefined') {
    const staffApp = document.getElementById('promoStaffApp');
    const optOutView = document.getElementById('promoCustomerOptOutView');
    if (staffApp) staffApp.classList.add('hidden');
    if (optOutView) optOutView.classList.remove('hidden');

    const maskedEl = document.getElementById('optOutMaskedPhone');
    if (maskedEl) {
      maskedEl.textContent = decodedPhone ? maskPhoneDisplay(decodedPhone) : 'Invalid link';
    }
    const confirmBtn = document.getElementById('btnConfirmSelfOptOut');
    if (confirmBtn && !decodedPhone) {
      confirmBtn.disabled = true;
      confirmBtn.classList.add('opacity-50', 'cursor-not-allowed');
    }
  }
  return decodedPhone;
}
window.initCustomerOptOutPortal = initCustomerOptOutPortal;

async function confirmCustomerSelfOptOut(explicitPhone = null) {
  const cleanPhone = normalizeOptOutPhone(explicitPhone || _activeSelfOptOutPhone);
  if (!cleanPhone) return { ok: false, error: 'Invalid phone token' };

  const btn = typeof document !== 'undefined' ? document.getElementById('btnConfirmSelfOptOut') : null;
  const statusBox = typeof document !== 'undefined' ? document.getElementById('optOutPortalStatus') : null;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1.5"></i> Updating preferences…';
  }

  // Pull latest cloud opt-out vault first so we never overwrite other customers' opt-outs
  loadPromoOptOuts();
  await pullPromoOptOutsFromGoogleCloud(true).catch(() => {});

  setPhoneOptOut(cleanPhone, true, { source: 'customer_self_link', pushCloud: false });
  const pushed = await pushPromoOptOutsToGoogleCloud(true).catch(() => false);

  if (typeof document !== 'undefined') {
    const confirmWrap = document.getElementById('optOutConfirmStep');
    const doneWrap = document.getElementById('optOutDoneStep');
    if (confirmWrap) confirmWrap.classList.add('hidden');
    if (doneWrap) doneWrap.classList.remove('hidden');
    if (statusBox) {
      statusBox.textContent = pushed
        ? 'Synced automatically with PMG Pharmacy Kota Sentosa.'
        : 'Saved locally — will sync with PMG Pharmacy.';
    }
  }
  return { ok: true, phone: cleanPhone, cloudSynced: pushed };
}
window.confirmCustomerSelfOptOut = confirmCustomerSelfOptOut;

async function undoCustomerSelfOptOut(explicitPhone = null) {
  const cleanPhone = normalizeOptOutPhone(explicitPhone || _activeSelfOptOutPhone);
  if (!cleanPhone) return { ok: false };

  await pullPromoOptOutsFromGoogleCloud(true).catch(() => {});
  setPhoneOptOut(cleanPhone, false, { pushCloud: false });
  const pushed = await pushPromoOptOutsToGoogleCloud(true).catch(() => false);

  if (typeof document !== 'undefined') {
    const confirmWrap = document.getElementById('optOutConfirmStep');
    const doneWrap = document.getElementById('optOutDoneStep');
    if (doneWrap) doneWrap.classList.add('hidden');
    if (confirmWrap) confirmWrap.classList.remove('hidden');
    const btn = document.getElementById('btnConfirmSelfOptOut');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-bell-slash mr-1.5"></i> Confirm Unsubscribe / 确认退订 / Sahkan Berhenti';
    }
    const statusBox = document.getElementById('optOutPortalStatus');
    if (statusBox) statusBox.textContent = '✅ Re-subscribed! You will continue receiving PMG member offers.';
  }
  return { ok: true, phone: cleanPhone, cloudSynced: pushed };
}
window.undoCustomerSelfOptOut = undoCustomerSelfOptOut;

// ─── EXPOSE GLOBALS FOR WINDOW & TESTS ─────────────────────────────────────────
if (typeof window !== 'undefined') {
  window.NUTRI_ALPHA_PRESET_CAMPAIGN = NUTRI_ALPHA_PRESET_CAMPAIGN;
  window.SHEEP_PLACENTA_PRESET_CAMPAIGN = SHEEP_PLACENTA_PRESET_CAMPAIGN;
  window.FLEXSURE_GOLD_PRESET_CAMPAIGN = FLEXSURE_GOLD_PRESET_CAMPAIGN;
  window.AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN = AIRDOC_RETINAL_SCREENING_PRESET_CAMPAIGN;
  window.OXXYMAX_SENIORCARE_PRESET_CAMPAIGN = OXXYMAX_SENIORCARE_PRESET_CAMPAIGN;
  window.AIRDOC_BOOKING_URL = AIRDOC_BOOKING_URL;
  window.PROMO_DEFAULT_TEMPLATES = PROMO_DEFAULT_TEMPLATES;
  window.PROMO_DYNAMIC_STYLES = PROMO_DYNAMIC_STYLES;
  window.getCampaignAiVariations = getCampaignAiVariations;
  window.getActiveDynamicStyleInfo = getActiveDynamicStyleInfo;
  window.rewriteSingleCustomerMessageWithAi = rewriteSingleCustomerMessageWithAi;
  window.filterPromoCustomers = filterPromoCustomers;
  window.formatTitleCase = formatTitleCase;
  window.cleanPhoneForWhatsApp = cleanPhoneForWhatsApp;
  window.validatePhoneNumber = validatePhoneNumber;
  window.detectCustomerLanguagePreference = detectCustomerLanguagePreference;
  window.translateEnglishPromo = translateEnglishPromo;
  window.resolvePromoSpintax = resolvePromoSpintax;
  window.encodeOptOutToken = encodeOptOutToken;
  window.decodeOptOutToken = decodeOptOutToken;
  window.maskPhoneDisplay = maskPhoneDisplay;
  window.buildCustomerOptOutUrl = buildCustomerOptOutUrl;
  window.getCustomerOptOutShortUrl = getCustomerOptOutShortUrl;
  window.isPhoneOptedOut = isPhoneOptedOut;
  window.setPhoneOptOut = setPhoneOptOut;
  window.getCustomerOptOutKey = getCustomerOptOutKey;
  window.getCustomerOptOutRecord = getCustomerOptOutRecord;
  window.isCustomerOptedOut = isCustomerOptedOut;
  window.setCustomerOptOut = setCustomerOptOut;
  window.pullPromoOptOutsFromGoogleCloud = pullPromoOptOutsFromGoogleCloud;
  window.pushPromoOptOutsToGoogleCloud = pushPromoOptOutsToGoogleCloud;
  window.getTodayPromoSendStats = getTodayPromoSendStats;
  window.getRemainingCooldownSeconds = getRemainingCooldownSeconds;
  window.recordPromoOutboundSend = recordPromoOutboundSend;
  window.checkAntiBanBeforeSend = checkAntiBanBeforeSend;
  window.generatePersonalizedMessage = generatePersonalizedMessage;
  window.getCustomerSentStatus = getCustomerSentStatus;
  window.setCustomerSentStatus = setCustomerSentStatus;
  window.parseCsvFileToCustomers = parseCsvFileToCustomers;
  window.classifyCardiometabolicMedication = classifyCardiometabolicMedication;
  window.sanitizeCustomerForHealthScreeningPdpa = sanitizeCustomerForHealthScreeningPdpa;
  window.importCustomersIntoActiveCampaign = importCustomersIntoActiveCampaign;
  window.copyPosterToClipboard = copyPosterToClipboard;
  window.getPosterForLanguage = getPosterForLanguage;
  window.buildGoogleFlowAvatarPromptPack = buildGoogleFlowAvatarPromptPack;
  window.generateAiGoogleFlowVideoPack = generateAiGoogleFlowVideoPack;
  window.copyMasterPromptAndOpenGoogleFlow = copyMasterPromptAndOpenGoogleFlow;
  window.calculateMiniMemberDayRoi = calculateMiniMemberDayRoi;
  window.updateMiniMemberDayRoiUi = updateMiniMemberDayRoiUi;
  window.loadVipMiniMemberDayTemplateIntoComposer = loadVipMiniMemberDayTemplateIntoComposer;
  window.renderPromoFy2027GrowthStudio = renderPromoFy2027GrowthStudio;
  window.getCleanBranchShortName = getCleanBranchShortName;
  window.getFullBranchBrandName = getFullBranchBrandName;
  window.getCampaignBookingSlug = getCampaignBookingSlug;
  window.getCampaignBookingConfig = getCampaignBookingConfig;
  window.isCampaignBookingEnabled = isCampaignBookingEnabled;
  window.buildCampaignPromoBookingUrl = buildCampaignPromoBookingUrl;
  window.getCampaignBookingShortAlias = getCampaignBookingShortAlias;
  window.getCampaignPromoBookingShortUrl = getCampaignPromoBookingShortUrl;
  window.prewarmCampaignBookingShortUrl = prewarmCampaignBookingShortUrl;
  window.buildBookingCtaBlock = buildBookingCtaBlock;
  window.ensurePromoMessageBrandAndBooking = ensurePromoMessageBrandAndBooking;
  window.publishPromoBookingCatalogToCloud = publishPromoBookingCatalogToCloud;
  window.renderPromoBookingConfigCard = renderPromoBookingConfigCard;
  window.toggleCampaignBookingEnabled = toggleCampaignBookingEnabled;
  window.updateCampaignCustomShortUrl = updateCampaignCustomShortUrl;
  window.shortenActiveCampaignBookingLinkNow = shortenActiveCampaignBookingLinkNow;
  window.copyActiveCampaignBookingLink = copyActiveCampaignBookingLink;
  window.addBookableItemToActiveCampaign = addBookableItemToActiveCampaign;
  window.removeBookableItemFromActiveCampaign = removeBookableItemFromActiveCampaign;
  Object.defineProperty(window, 'promoActiveCampaign', {
    get: () => promoActiveCampaign,
    set: (v) => { promoActiveCampaign = v; },
    configurable: true
  });
  Object.defineProperty(window, 'promoComposerState', {
    get: () => promoComposerState,
    set: (v) => { promoComposerState = v; },
    configurable: true
  });
  Object.defineProperty(window, 'promoAntiBanConfig', {
    get: () => promoAntiBanConfig,
    set: (v) => { promoAntiBanConfig = v; },
    configurable: true
  });
  Object.defineProperty(window, 'promoOptOutMap', {
    get: () => promoOptOutMap,
    set: (v) => { promoOptOutMap = v; },
    configurable: true
  });
}

// v105: Anti-resurrection timestamped tombstones for unmark/reset/opt-out/deleted campaigns
const PMG_PROMO_TOMBSTONES_KEY_V105 = 'pmg_promo_tombstones_v105';
function recordPromoTombstone(bucket, key) {
  try {
    const map = JSON.parse(localStorage.getItem(PMG_PROMO_TOMBSTONES_KEY_V105) || '{}') || {};
    if (!map[bucket] || typeof map[bucket] !== 'object') map[bucket] = {};
    map[bucket][String(key)] = new Date().toISOString();
    localStorage.setItem(PMG_PROMO_TOMBSTONES_KEY_V105, JSON.stringify(map));
  } catch (_) {}
}
function getPromoTombstoneTs(bucket, key) {
  try {
    const map = JSON.parse(localStorage.getItem(PMG_PROMO_TOMBSTONES_KEY_V105) || '{}') || {};
    const v = map[bucket] && map[bucket][String(key)];
    return v ? (new Date(v).getTime() || 0) : 0;
  } catch (_) { return 0; }
}
function clearPromoTombstone(bucket, key) {
  try {
    const map = JSON.parse(localStorage.getItem(PMG_PROMO_TOMBSTONES_KEY_V105) || '{}') || {};
    if (map[bucket] && Object.prototype.hasOwnProperty.call(map[bucket], String(key))) {
      delete map[bucket][String(key)];
      localStorage.setItem(PMG_PROMO_TOMBSTONES_KEY_V105, JSON.stringify(map));
    }
  } catch (_) {}
}
if (typeof window !== 'undefined') {
  window.PROMO_PROGRESS_CLOUD_VAULT_KEY = PROMO_PROGRESS_CLOUD_VAULT_KEY;
  window.recordPromoTombstone = recordPromoTombstone;
  window.getPromoTombstoneTs = getPromoTombstoneTs;
  window.clearPromoTombstone = clearPromoTombstone;
}

// ─── v121: CHROME EXTENSION AUTO-PILOT (AUTO-CLICK + POSTER PASTE & SEND) ─────
const STORAGE_PROMO_AUTOPILOT = 'pmg_promo_autopilot_cfg_v1';
const PROMO_AP_PAGE_SOURCE = 'PMG_PROMO_PAGE';
const PROMO_AP_EXT_SOURCE = 'PMG_PROMO_EXT';
const PROMO_AUTOPILOT_RECOMMENDED_EXT_VERSION = '1.0.3';

function compareAutoPilotSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function isPromoAutoPilotExtOutdated() {
  if (!promoAutoPilotState.extensionConnected) return false;
  return compareAutoPilotSemver(promoAutoPilotState.extensionVersion, PROMO_AUTOPILOT_RECOMMENDED_EXT_VERSION) < 0;
}

let promoAutoPilotConfig = {
  minSec: 30,
  maxSec: 65,
  attachPoster: true
};

const promoAutoPilotState = {
  extensionConnected: false,
  extensionVersion: '',
  running: false,
  paused: false,
  busy: false,
  activeJobId: '',
  activeCustomerId: '',
  activeCleanPhone: '',
  activeCampaignId: '',
  countdownSec: 0,
  countdownTimerId: null,
  jobTimeoutId: null,
  bridgeBound: false,
  skippedIds: new Set(),
  sessionSentCount: 0,
  currentCustomerName: '',
  lastStatusText: '',
  lastErrorText: ''
};

function getAutoPilotTargetOrigin() {
  try {
    if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null') {
      return window.location.origin;
    }
  } catch (_) {}
  return '*';
}

function clampAutoPilotDelayRange(minRaw, maxRaw) {
  let minSec = parseInt(minRaw, 10);
  let maxSec = parseInt(maxRaw, 10);
  if (!Number.isFinite(minSec)) minSec = 30;
  if (!Number.isFinite(maxSec)) maxSec = 65;
  minSec = Math.max(15, Math.min(180, minSec));
  maxSec = Math.max(15, Math.min(300, maxSec));
  if (maxSec < minSec) maxSec = minSec;
  return { minSec, maxSec };
}

function loadPromoAutoPilotConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_PROMO_AUTOPILOT);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const range = clampAutoPilotDelayRange(parsed.minSec, parsed.maxSec);
        promoAutoPilotConfig = {
          minSec: range.minSec,
          maxSec: range.maxSec,
          attachPoster: parsed.attachPoster !== false
        };
      }
    }
  } catch (_) {}
  return promoAutoPilotConfig;
}

function savePromoAutoPilotConfig() {
  try {
    localStorage.setItem(STORAGE_PROMO_AUTOPILOT, JSON.stringify(promoAutoPilotConfig));
  } catch (_) {}
}

function updatePromoAutoPilotSettings() {
  if (typeof document !== 'undefined') {
    const minEl = document.getElementById('promoAutoPilotMinSec');
    const maxEl = document.getElementById('promoAutoPilotMaxSec');
    const posterEl = document.getElementById('promoAutoPilotAttachPoster');
    const range = clampAutoPilotDelayRange(
      minEl ? minEl.value : promoAutoPilotConfig.minSec,
      maxEl ? maxEl.value : promoAutoPilotConfig.maxSec
    );
    promoAutoPilotConfig.minSec = range.minSec;
    promoAutoPilotConfig.maxSec = range.maxSec;
    if (posterEl) promoAutoPilotConfig.attachPoster = Boolean(posterEl.checked);
    if (minEl) minEl.value = String(range.minSec);
    if (maxEl) maxEl.value = String(range.maxSec);
  }
  savePromoAutoPilotConfig();
  renderPromoAutoPilotUI();
}
window.updatePromoAutoPilotSettings = updatePromoAutoPilotSettings;

function clearAutoPilotTimers() {
  if (promoAutoPilotState.countdownTimerId) {
    try { clearInterval(promoAutoPilotState.countdownTimerId); } catch (_) {}
    promoAutoPilotState.countdownTimerId = null;
  }
  if (promoAutoPilotState.jobTimeoutId) {
    try { clearTimeout(promoAutoPilotState.jobTimeoutId); } catch (_) {}
    promoAutoPilotState.jobTimeoutId = null;
  }
}

function computeAutoPilotDelaySeconds() {
  const { minSec, maxSec } = clampAutoPilotDelayRange(promoAutoPilotConfig.minSec, promoAutoPilotConfig.maxSec);
  return minSec + Math.floor(Math.random() * (maxSec - minSec + 1));
}

function getNextEligibleAutoPilotCustomer() {
  if (!promoActiveCampaign) return null;
  const campaignId = promoActiveCampaign.id;
  const customers = Array.isArray(promoActiveCampaign.customers) ? promoActiveCampaign.customers : [];
  const langFilter = (typeof promoFilter !== 'undefined' && promoFilter.language) ? promoFilter.language : 'all';
  const pool = langFilter === 'all'
    ? customers
    : customers.filter(c => {
        const cls = getCustomerClassifiedLanguage(c);
        return langFilter === 'zh' ? cls === 'zh' : cls !== 'zh';
      });
  return pool.find(c => {
    if (!c || promoAutoPilotState.skippedIds.has(c.id)) return false;
    const st = getCustomerSentStatus(campaignId, c.id);
    const val = validatePhoneNumber(c.phone);
    return (!st || !st.sent) && val.valid && !isCustomerOptedOut(c);
  }) || null;
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    if (!blob) return resolve('');
    if (typeof FileReader !== 'function') return resolve('');
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    } catch (_) {
      resolve('');
    }
  });
}

function renderPromoAutoPilotUI() {
  if (typeof document === 'undefined') return;
  const badge = document.getElementById('promoAutoPilotExtBadge');
  const toggleBtn = document.getElementById('promoAutoPilotToggleBtn');
  const stopBtn = document.getElementById('promoAutoPilotStopBtn');
  const minEl = document.getElementById('promoAutoPilotMinSec');
  const maxEl = document.getElementById('promoAutoPilotMaxSec');
  const posterEl = document.getElementById('promoAutoPilotAttachPoster');
  const banner = document.getElementById('promoAutoPilotStatusBanner');

  if (minEl && minEl.value !== String(promoAutoPilotConfig.minSec)) minEl.value = String(promoAutoPilotConfig.minSec);
  if (maxEl && maxEl.value !== String(promoAutoPilotConfig.maxSec)) maxEl.value = String(promoAutoPilotConfig.maxSec);
  if (posterEl) posterEl.checked = Boolean(promoAutoPilotConfig.attachPoster);

  if (badge) {
    if (promoAutoPilotState.extensionConnected) {
      if (isPromoAutoPilotExtOutdated()) {
        badge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300';
        badge.textContent = `🟡 Helper v${promoAutoPilotState.extensionVersion || 'old'} → Update to v${PROMO_AUTOPILOT_RECOMMENDED_EXT_VERSION}`;
      } else {
        badge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300';
        badge.textContent = `🟢 Chrome Helper Connected${promoAutoPilotState.extensionVersion ? ' (v' + promoAutoPilotState.extensionVersion + ')' : ''}`;
      }
    } else {
      badge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200';
      badge.textContent = '⚪ Chrome Helper Not Installed';
    }
  }

  if (toggleBtn) {
    if (promoAutoPilotState.running) {
      toggleBtn.className = 'px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer';
      toggleBtn.innerHTML = '<i class="fa-solid fa-pause"></i> <span>Pause Auto-Pilot</span>';
    } else if (promoAutoPilotState.paused) {
      toggleBtn.className = 'px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer';
      toggleBtn.innerHTML = '<i class="fa-solid fa-play"></i> <span>Resume Auto-Pilot</span>';
    } else {
      toggleBtn.className = 'px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer';
      toggleBtn.innerHTML = '<i class="fa-solid fa-play"></i> <span>Start Auto-Pilot</span>';
    }
  }

  if (stopBtn) {
    if (promoAutoPilotState.running || promoAutoPilotState.paused || promoAutoPilotState.busy) {
      stopBtn.classList.remove('hidden');
    } else {
      stopBtn.classList.add('hidden');
    }
  }

  if (banner) {
    if (promoAutoPilotState.lastErrorText) {
      banner.className = 'text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2';
      banner.textContent = promoAutoPilotState.lastErrorText;
    } else if (promoAutoPilotState.running && promoAutoPilotState.busy) {
      banner.className = 'text-[11px] font-bold text-teal-900 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2';
      banner.textContent = promoAutoPilotState.lastStatusText || `Sending to ${promoAutoPilotState.currentCustomerName || 'next customer'} in WhatsApp Web...`;
    } else if (promoAutoPilotState.running && promoAutoPilotState.countdownSec > 0) {
      banner.className = 'text-[11px] font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2';
      banner.textContent = `⏳ Next send in ${promoAutoPilotState.countdownSec}s (random ${promoAutoPilotConfig.minSec}–${promoAutoPilotConfig.maxSec}s anti-ban delay) · Sent this session: ${promoAutoPilotState.sessionSentCount}`;
    } else if (promoAutoPilotState.lastStatusText) {
      banner.className = 'text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2';
      banner.textContent = promoAutoPilotState.lastStatusText;
    } else if (isPromoAutoPilotExtOutdated()) {
      banner.className = 'text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2';
      banner.textContent = `🟡 Outdated Chrome Helper detected (v${promoAutoPilotState.extensionVersion}). Download v${PROMO_AUTOPILOT_RECOMMENDED_EXT_VERSION}, overwrite the loaded folder (do not nest a subfolder), click Reload (↻) in chrome://extensions, then refresh this page.`;
    } else {
      banner.className = 'text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2';
      banner.textContent = promoAutoPilotState.extensionConnected
        ? `Ready. Click Start Auto-Pilot to send with random ${promoAutoPilotConfig.minSec}–${promoAutoPilotConfig.maxSec}s pacing & ${promoAutoPilotConfig.attachPoster ? 'auto-pasted posters' : 'text-only mode'}.`
        : 'Ready. Install the Chrome Helper once per PC (laptop / outlet counter) to enable automatic poster paste & send.';
    }
  }
}

function openPromoAutoPilotSetupModal() {
  if (typeof document === 'undefined') return;
  const modal = document.getElementById('promoAutoPilotSetupModal');
  if (modal) modal.classList.remove('hidden');
}
window.openPromoAutoPilotSetupModal = openPromoAutoPilotSetupModal;

function closePromoAutoPilotSetupModal() {
  if (typeof document === 'undefined') return;
  const modal = document.getElementById('promoAutoPilotSetupModal');
  if (modal) modal.classList.add('hidden');
}
window.closePromoAutoPilotSetupModal = closePromoAutoPilotSetupModal;

function pingPromoAutoPilotExtension(showFeedback = false) {
  if (typeof window === 'undefined' || typeof window.postMessage !== 'function') return;
  try {
    window.postMessage({ source: PROMO_AP_PAGE_SOURCE, type: 'PING' }, getAutoPilotTargetOrigin());
  } catch (_) {}
  if (showFeedback && typeof setTimeout === 'function') {
    setTimeout(() => {
      if (promoAutoPilotState.extensionConnected) {
        showPromoToast(`🟢 PMG Chrome Helper connected (v${promoAutoPilotState.extensionVersion || '1.0.0'})!`);
      } else {
        showPromoToast('⚠️ Chrome Helper not detected yet. Load unpacked folder at chrome://extensions, then refresh this page.');
      }
      renderPromoAutoPilotUI();
    }, 350);
  }
}
window.pingPromoAutoPilotExtension = pingPromoAutoPilotExtension;

function startAutoPilotCountdown(seconds, onComplete) {
  if (promoAutoPilotState.countdownTimerId) {
    try { clearInterval(promoAutoPilotState.countdownTimerId); } catch (_) {}
    promoAutoPilotState.countdownTimerId = null;
  }
  const secs = Math.max(0, Math.round(Number(seconds) || 0));
  promoAutoPilotState.countdownSec = secs;
  renderPromoAutoPilotUI();
  if (secs <= 0) {
    if (typeof onComplete === 'function') onComplete();
    return;
  }
  promoAutoPilotState.countdownTimerId = setInterval(() => {
    if (!promoAutoPilotState.running) {
      clearInterval(promoAutoPilotState.countdownTimerId);
      promoAutoPilotState.countdownTimerId = null;
      return;
    }
    promoAutoPilotState.countdownSec = Math.max(0, promoAutoPilotState.countdownSec - 1);
    renderPromoAutoPilotUI();
    if (promoAutoPilotState.countdownSec <= 0) {
      clearInterval(promoAutoPilotState.countdownTimerId);
      promoAutoPilotState.countdownTimerId = null;
      if (typeof onComplete === 'function') onComplete();
    }
  }, 1000);
}

async function dispatchNextAutoPilotCustomer() {
  if (!promoAutoPilotState.running || promoAutoPilotState.busy) return { ok: false, skipped: true };
  if (!promoActiveCampaign) {
    promoAutoPilotState.running = false;
    promoAutoPilotState.paused = true;
    promoAutoPilotState.lastErrorText = '⚠️ No active campaign loaded. Select a campaign first.';
    renderPromoAutoPilotUI();
    return { ok: false, error: 'no_campaign' };
  }

  // Enforce Daily Safe Quota cleanly (ZERO blocking confirm dialogs!)
  const modeKey = (promoAntiBanConfig && ANTI_BAN_MODES[promoAntiBanConfig.mode]) ? promoAntiBanConfig.mode : 'warmup';
  if (modeKey !== 'off') {
    const stats = getTodayPromoSendStats();
    if (stats.count >= stats.dailyCap) {
      clearAutoPilotTimers();
      promoAutoPilotState.running = false;
      promoAutoPilotState.paused = true;
      promoAutoPilotState.countdownSec = 0;
      promoAutoPilotState.lastErrorText = '';
      promoAutoPilotState.lastStatusText = `🛡️ Auto-Pilot paused — Daily Safe Quota reached (${stats.count} / ${stats.dailyCap}). Resume tomorrow or switch Anti-Ban mode.`;
      renderPromoAutoPilotUI();
      showPromoToast(promoAutoPilotState.lastStatusText);
      return { ok: false, paused: true, reason: 'daily_quota' };
    }
  }

  const cust = getNextEligibleAutoPilotCustomer();
  if (!cust) {
    clearAutoPilotTimers();
    promoAutoPilotState.running = false;
    promoAutoPilotState.paused = false;
    promoAutoPilotState.busy = false;
    promoAutoPilotState.countdownSec = 0;
    promoAutoPilotState.lastErrorText = '';
    promoAutoPilotState.lastStatusText = `🎉 Auto-Pilot complete! All eligible customers contacted (${promoAutoPilotState.sessionSentCount} sent this session).`;
    renderPromoAutoPilotUI();
    showPromoToast(promoAutoPilotState.lastStatusText);
    return { ok: true, done: true };
  }

  const val = validatePhoneNumber(cust.phone);
  if (!val.valid) {
    promoAutoPilotState.skippedIds.add(cust.id);
    return dispatchNextAutoPilotCustomer();
  }

  promoAutoPilotState.busy = true;
  promoAutoPilotState.lastErrorText = '';
  promoAutoPilotState.currentCustomerName = formatTitleCase(cust.name || cust.phone);
  const effLang = getCustomerEffectiveLanguage(cust);
  promoAutoPilotState.lastStatusText = `🚀 Sending to ${promoAutoPilotState.currentCustomerName} (${val.cleanPhone})${promoAutoPilotConfig.attachPoster ? ' with matching poster' : ''}...`;
  renderPromoAutoPilotUI();

  // Build personalized anti-ban message & shorten URLs if helper is available
  let finalMsg = generatePersonalizedMessage(cust).replace(/\uFFFD/g, '•');
  if (typeof window !== 'undefined' && typeof window.pmgApplyCachedShortUrlsToMessage === 'function') {
    finalMsg = window.pmgApplyCachedShortUrlsToMessage(finalMsg);
  }
  if (typeof window !== 'undefined' && typeof window.pmgShortenUrlsInMessage === 'function') {
    try {
      finalMsg = await window.pmgShortenUrlsInMessage(finalMsg, { timeoutMs: 2800 });
    } catch (_) {}
  }
  if (typeof window !== 'undefined' && typeof window.sanitizeWhatsAppMessage === 'function') {
    finalMsg = window.sanitizeWhatsAppMessage(finalMsg);
  }

  // Always target web.whatsapp.com directly so Chrome skips OS WhatsApp Desktop launcher prompts
  const waWebUrl = `https://web.whatsapp.com/send?phone=${encodeURIComponent(val.cleanPhone)}&text=${encodeURIComponent(finalMsg)}`;

  // Resolve exact language-matched PNG poster data URL if enabled
  let posterDataUrl = '';
  let posterFileName = 'promo-poster.png';
  let langLabel = effLang === 'zh' ? '🇨🇳 华语' : '🇲🇾🇬🇧 EN/BM';
  if (promoAutoPilotConfig.attachPoster) {
    try {
      const posterInfo = getPosterForLanguage(effLang);
      if (posterInfo) {
        langLabel = posterInfo.langSlot === 'zh' ? '🇨🇳 华语' : '🇲🇾🇬🇧 EN/BM';
        posterFileName = posterInfo.fileName || (posterInfo.langSlot === 'zh' ? 'promo-poster-zh.png' : 'promo-poster-en.png');
        let blob = posterInfo.blob;
        if (!blob && posterInfo.rawUrl && !String(posterInfo.rawUrl).startsWith('data:image/')) {
          blob = await preparePosterBlobForSlot(posterInfo.langSlot, posterInfo.rawUrl);
        }
        if (blob) {
          posterDataUrl = await blobToDataUrl(blob);
        }
        if (!posterDataUrl && posterInfo.rawUrl && String(posterInfo.rawUrl).startsWith('data:image/')) {
          posterDataUrl = String(posterInfo.rawUrl);
        }
      }
    } catch (_) {}
  }

  const jobId = 'AP-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  promoAutoPilotState.activeJobId = jobId;
  promoAutoPilotState.activeCustomerId = cust.id;
  promoAutoPilotState.activeCleanPhone = val.cleanPhone;
  promoAutoPilotState.activeCampaignId = promoActiveCampaign.id;

  const job = {
    jobId,
    phone: val.cleanPhone,
    customerName: promoAutoPilotState.currentCustomerName,
    message: finalMsg,
    waWebUrl,
    attachPoster: Boolean(promoAutoPilotConfig.attachPoster && posterDataUrl),
    posterDataUrl,
    posterFileName,
    langLabel
  };

  if (promoAutoPilotState.jobTimeoutId) {
    try { clearTimeout(promoAutoPilotState.jobTimeoutId); } catch (_) {}
  }
  if (typeof setTimeout === 'function') {
    promoAutoPilotState.jobTimeoutId = setTimeout(() => {
      handlePromoAutoPilotJobResult({
        jobId,
        ok: false,
        code: 'TIMEOUT',
        error: 'Timed out waiting for WhatsApp Web tab response (65s). Check WhatsApp Web and click Resume.'
      });
    }, 65000);
  }

  if (typeof window !== 'undefined' && typeof window.postMessage === 'function') {
    window.postMessage({ source: PROMO_AP_PAGE_SOURCE, type: 'SEND_WHATSAPP_JOB', job }, getAutoPilotTargetOrigin());
  }
  renderPromoAutoPilotUI();
  return { ok: true, job };
}

function handlePromoAutoPilotJobResult(data) {
  if (!data || !promoAutoPilotState.activeJobId) return;
  if (data.jobId && data.jobId !== promoAutoPilotState.activeJobId) return;

  if (promoAutoPilotState.jobTimeoutId) {
    try { clearTimeout(promoAutoPilotState.jobTimeoutId); } catch (_) {}
    promoAutoPilotState.jobTimeoutId = null;
  }

  const custId = promoAutoPilotState.activeCustomerId;
  const cleanPhone = promoAutoPilotState.activeCleanPhone;
  const campaignId = promoAutoPilotState.activeCampaignId;
  const custName = promoAutoPilotState.currentCustomerName || 'Customer';

  promoAutoPilotState.busy = false;
  promoAutoPilotState.activeJobId = '';

  if (data.ok === true) {
    promoAutoPilotState.lastErrorText = '';
    promoAutoPilotState.sessionSentCount += 1;
    recordPromoOutboundSend(custId, cleanPhone, campaignId);
    setCustomerSentStatus(campaignId, custId, true);
    if (typeof updateSingleCustomerRowInTable === 'function') updateSingleCustomerRowInTable(custId);
    if (typeof renderPromoKpis === 'function') renderPromoKpis();
    if (typeof renderPromoChatPreview === 'function') renderPromoChatPreview();
    if (typeof renderPromoAntiBanShieldUI === 'function') renderPromoAntiBanShieldUI();

    showPromoToast(`✅ Auto-Pilot sent${data.posterAttached ? ' poster + text' : ''} to ${custName}!`);

    if (!promoAutoPilotState.running) {
      promoAutoPilotState.lastStatusText = `✅ Last sent to ${custName}. Auto-Pilot paused.`;
      renderPromoAutoPilotUI();
      return;
    }

    // Check daily quota right after send before scheduling next customer
    const modeKey = (promoAntiBanConfig && ANTI_BAN_MODES[promoAntiBanConfig.mode]) ? promoAntiBanConfig.mode : 'warmup';
    if (modeKey !== 'off') {
      const stats = getTodayPromoSendStats();
      if (stats.count >= stats.dailyCap) {
        clearAutoPilotTimers();
        promoAutoPilotState.running = false;
        promoAutoPilotState.paused = true;
        promoAutoPilotState.countdownSec = 0;
        promoAutoPilotState.lastStatusText = `🛡️ Auto-Pilot paused — Daily Safe Quota reached (${stats.count} / ${stats.dailyCap}).`;
        renderPromoAutoPilotUI();
        showPromoToast(promoAutoPilotState.lastStatusText);
        return;
      }
    }

    const delaySec = computeAutoPilotDelaySeconds();
    promoAutoPilotState.lastStatusText = `✅ Sent to ${custName}. Waiting ${delaySec}s before next customer...`;
    startAutoPilotCountdown(delaySec, () => {
      dispatchNextAutoPilotCustomer();
    });
    return;
  }

  if (data.code === 'INVALID_NUMBER') {
    if (custId) promoAutoPilotState.skippedIds.add(custId);
    promoAutoPilotState.lastErrorText = '';
    promoAutoPilotState.lastStatusText = `⚠️ Skipped ${custName} (not registered on WhatsApp). Continuing in 5s...`;
    showPromoToast(promoAutoPilotState.lastStatusText);
    if (promoAutoPilotState.running) {
      startAutoPilotCountdown(5, () => {
        dispatchNextAutoPilotCustomer();
      });
    } else {
      renderPromoAutoPilotUI();
    }
    return;
  }

  // Pause cleanly on WA_NOT_LOGGED_IN, POSTER_ATTACH_FAILED, TAB_CLOSED, TIMEOUT, etc.
  clearAutoPilotTimers();
  promoAutoPilotState.running = false;
  promoAutoPilotState.paused = true;
  promoAutoPilotState.countdownSec = 0;
  promoAutoPilotState.lastErrorText = `⚠️ Auto-Pilot paused: ${data.error || 'WhatsApp Web error occurred.'}`;
  showPromoToast(promoAutoPilotState.lastErrorText);
  renderPromoAutoPilotUI();
}

function bindPromoAutoPilotBridge() {
  if (promoAutoPilotState.bridgeBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  promoAutoPilotState.bridgeBound = true;
  window.addEventListener('message', (ev) => {
    const data = ev && ev.data;
    if (!data || data.source !== PROMO_AP_EXT_SOURCE) return;
    const expectedOrigin = getAutoPilotTargetOrigin();
    if (expectedOrigin !== '*' && ev.origin && ev.origin !== expectedOrigin) return;

    if (data.type === 'PONG') {
      promoAutoPilotState.extensionConnected = true;
      promoAutoPilotState.extensionVersion = String(data.version || '1.0.0');
      renderPromoAutoPilotUI();
      return;
    }
    if (data.type === 'JOB_RESULT') {
      handlePromoAutoPilotJobResult(data);
      return;
    }
    if (data.type === 'ABORTED') {
      clearAutoPilotTimers();
      promoAutoPilotState.running = false;
      promoAutoPilotState.paused = true;
      promoAutoPilotState.busy = false;
      promoAutoPilotState.activeJobId = '';
      promoAutoPilotState.countdownSec = 0;
      promoAutoPilotState.lastStatusText = '⏸️ Auto-Pilot stopped from extension.';
      renderPromoAutoPilotUI();
    }
  });
}

function startPromoAutoPilot() {
  if (!promoAutoPilotState.extensionConnected) {
    promoAutoPilotState.lastErrorText = '⚠️ Install & enable the PMG Chrome Helper extension first so Chrome can paste posters into WhatsApp Web.';
    renderPromoAutoPilotUI();
    showPromoToast(promoAutoPilotState.lastErrorText);
    openPromoAutoPilotSetupModal();
    return { ok: false, reason: 'extension_missing' };
  }
  updatePromoAutoPilotSettings();
  const modeKey = (promoAntiBanConfig && ANTI_BAN_MODES[promoAntiBanConfig.mode]) ? promoAntiBanConfig.mode : 'warmup';
  if (modeKey !== 'off') {
    const stats = getTodayPromoSendStats();
    if (stats.count >= stats.dailyCap) {
      clearAutoPilotTimers();
      promoAutoPilotState.running = false;
      promoAutoPilotState.paused = true;
      promoAutoPilotState.countdownSec = 0;
      promoAutoPilotState.lastErrorText = '';
      promoAutoPilotState.lastStatusText = `🛡️ Auto-Pilot paused — Daily Safe Quota reached (${stats.count} / ${stats.dailyCap}). Resume tomorrow or switch Anti-Ban mode.`;
      renderPromoAutoPilotUI();
      showPromoToast(promoAutoPilotState.lastStatusText);
      return { ok: false, paused: true, reason: 'daily_quota' };
    }
  }
  promoAutoPilotState.running = true;
  promoAutoPilotState.paused = false;
  promoAutoPilotState.lastErrorText = '';
  const remSec = (typeof getRemainingCooldownSeconds === 'function') ? getRemainingCooldownSeconds() : 0;
  if (remSec > 0) {
    promoAutoPilotState.lastStatusText = `⏳ Waiting ${remSec}s cooldown before starting Auto-Pilot...`;
    startAutoPilotCountdown(remSec, () => {
      dispatchNextAutoPilotCustomer();
    });
  } else {
    dispatchNextAutoPilotCustomer();
  }
  renderPromoAutoPilotUI();
  return { ok: true };
}

function pausePromoAutoPilot() {
  clearAutoPilotTimers();
  const wasBusy = promoAutoPilotState.busy;
  promoAutoPilotState.running = false;
  promoAutoPilotState.paused = true;
  promoAutoPilotState.countdownSec = 0;
  promoAutoPilotState.lastStatusText = `⏸️ Auto-Pilot paused (Sent this session: ${promoAutoPilotState.sessionSentCount}).`;
  if (wasBusy && typeof window !== 'undefined' && typeof window.postMessage === 'function') {
    window.postMessage({ source: PROMO_AP_PAGE_SOURCE, type: 'ABORT_JOB' }, getAutoPilotTargetOrigin());
    promoAutoPilotState.busy = false;
    promoAutoPilotState.activeJobId = '';
  }
  renderPromoAutoPilotUI();
}

function stopPromoAutoPilot() {
  clearAutoPilotTimers();
  promoAutoPilotState.running = false;
  promoAutoPilotState.paused = false;
  promoAutoPilotState.busy = false;
  promoAutoPilotState.activeJobId = '';
  promoAutoPilotState.countdownSec = 0;
  promoAutoPilotState.lastErrorText = '';
  promoAutoPilotState.lastStatusText = `⏹️ Auto-Pilot stopped (Sent this session: ${promoAutoPilotState.sessionSentCount}).`;
  if (typeof window !== 'undefined' && typeof window.postMessage === 'function') {
    window.postMessage({ source: PROMO_AP_PAGE_SOURCE, type: 'ABORT_JOB' }, getAutoPilotTargetOrigin());
  }
  renderPromoAutoPilotUI();
}
window.stopPromoAutoPilot = stopPromoAutoPilot;

function togglePromoAutoPilot() {
  if (promoAutoPilotState.running) {
    pausePromoAutoPilot();
    return { ok: true, running: false };
  }
  return startPromoAutoPilot();
}
window.togglePromoAutoPilot = togglePromoAutoPilot;

function initPromoAutoPilot() {
  loadPromoAutoPilotConfig();
  bindPromoAutoPilotBridge();
  renderPromoAutoPilotUI();
  pingPromoAutoPilotExtension(false);
  if (typeof setTimeout === 'function') {
    setTimeout(() => {
      if (!promoAutoPilotState.extensionConnected) pingPromoAutoPilotExtension(false);
    }, 600);
  }
}

if (typeof window !== 'undefined') {
  window.initPromoAutoPilot = initPromoAutoPilot;
  window.pmgPromoAutoPilot = {
    getState: () => Object.assign({}, promoAutoPilotState, { skippedIds: Array.from(promoAutoPilotState.skippedIds) }),
    getConfig: () => Object.assign({}, promoAutoPilotConfig),
    setExtensionConnectedForTest: (connected, version = '1.0.0') => {
      promoAutoPilotState.extensionConnected = Boolean(connected);
      promoAutoPilotState.extensionVersion = version;
      renderPromoAutoPilotUI();
    },
    getNextEligibleAutoPilotCustomer,
    computeAutoPilotDelaySeconds,
    dispatchNextAutoPilotCustomer,
    handlePromoAutoPilotJobResult,
    startPromoAutoPilot,
    pausePromoAutoPilot,
    stopPromoAutoPilot,
    isExtensionOutdated: isPromoAutoPilotExtOutdated,
    recommendedExtVersion: PROMO_AUTOPILOT_RECOMMENDED_EXT_VERSION,
    _resetForTest: () => {
      clearAutoPilotTimers();
      promoAutoPilotConfig = { minSec: 30, maxSec: 65, attachPoster: true };
      promoAutoPilotState.extensionConnected = false;
      promoAutoPilotState.extensionVersion = '';
      promoAutoPilotState.running = false;
      promoAutoPilotState.paused = false;
      promoAutoPilotState.busy = false;
      promoAutoPilotState.activeJobId = '';
      promoAutoPilotState.activeCustomerId = '';
      promoAutoPilotState.activeCleanPhone = '';
      promoAutoPilotState.activeCampaignId = '';
      promoAutoPilotState.countdownSec = 0;
      promoAutoPilotState.bridgeBound = false;
      promoAutoPilotState.skippedIds = new Set();
      promoAutoPilotState.sessionSentCount = 0;
      promoAutoPilotState.currentCustomerName = '';
      promoAutoPilotState.lastStatusText = '';
      promoAutoPilotState.lastErrorText = '';
    }
  };
}

