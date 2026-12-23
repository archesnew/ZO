export function recordAnnualFinance(world, day, income, expenses, craftProfit) {
  const year=Math.floor(day/365), ledger=world.economy.annualFinance??={current:null,history:[]};
  if(ledger.current?.year!==year){
    if(ledger.current){ledger.history.unshift(ledger.current);ledger.history=ledger.history.slice(0,5);}
    ledger.current={year,fromDay:day,days:0,income:0,expenses:0,craftProfit:0};
  }
  const item=ledger.current;
  if(item.lastDay===day)return;
  item.days++;item.lastDay=day;item.income+=income;item.expenses+=expenses;item.craftProfit+=craftProfit;
  item.treasuryNet=item.income-item.expenses;
  const savings=world.citizens.filter(p=>p.outpost==null).reduce((sum,p)=>sum+(p.savings??0),0);
  if(item.openingSavings==null)item.openingSavings=savings;
  item.residentSavings=savings;item.residentSavingsChange=savings-item.openingSavings;
  item.complete=item.fromDay===year*365&&item.days>=365;
}
