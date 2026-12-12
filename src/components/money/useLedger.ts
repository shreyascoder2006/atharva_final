import { useMemo } from 'react';

import type { LedgerRow } from '@/components/dash/ledger';
import { invoiceText, LIVE_IDS, moneyToUsd, STATIC_INVOICES } from '@/data/finance';
import { FLEET } from '@/data/fleet';
import { WATCH_BY_ID } from '@/data/portfolio';
import { ROLES, type Role } from '@/data/shipment';
import { XRAY_SETS } from '@/data/xray';
import { escrowStatus, milestoneStatuses } from '@/lib/schedule';
import { payeeOf, useScheduleFor, useShipment } from '@/store/shipment';

const CATEGORY: Record<Role, string> = { transporter: 'Inland haulage', broker: 'Customs & CHA', forwarder: 'Freight', exporter: 'LC / CAD proceeds' };
const FIXED = { freight: 'Freight', customs: 'Customs & CHA', inland: 'Inland haulage', port: 'Port & THC', insurance: 'Insurance', demurrage: 'Demurrage' } as const;

/** Every invoice on the book: escrow payouts from the live shipments, and the rest. */
export function useLedger(): LedgerRow[] {
  const assignments = useShipment((s) => s.assignments);
  const nowH = useShipment((s) => s.nowH);
  const a = useScheduleFor('SHP-2611-0482');
  const b = useScheduleFor('SHP-2611-0519');
  const c = useScheduleFor('SHP-2611-0494');
  return useMemo<LedgerRow[]>(() => {
    const scheds = { 'SHP-2611-0482': a, 'SHP-2611-0519': b, 'SHP-2611-0494': c } as const;
    const live = LIVE_IDS.flatMap((id) => {
      const ms = milestoneStatuses(scheds[id], nowH, nowH);
      return FLEET[id].escrow.map((e, i): LedgerRow => {
        const st = escrowStatus(ms[e.trigger]);
        const plan = scheds[id].byId[e.trigger];
        return {
          id: `ESC-${id.slice(4)}-${String(i + 1).padStart(2, '0')}`,
          shipment: id,
          payee: payeeOf(assignments, id, e),
          role: e.id,
          category: CATEGORY[e.id],
          usd: moneyToUsd(e.amount),
          original: e.amount,
          dueH: plan?.actualH ?? plan?.plannedH ?? nowH,
          status: st === 'released' ? 'Settled' : st === 'blocked' ? 'On hold' : 'In escrow',
          // Proceeds are billed to the buyer; every partner payout to the exporter.
          billTo: e.id === 'exporter' ? XRAY_SETS[id].docs[0].values.consignee : FLEET[id].parties.exporter.org,
          trigger: e.triggerLabel.replace(/^on /, ''),
        };
      });
    });
    const fixed = STATIC_INVOICES.map(
      (x): LedgerRow => ({
        id: x.id,
        shipment: x.shipment,
        payee: x.payee,
        role: null,
        category: FIXED[x.category],
        usd: x.amountUsd,
        original: invoiceText(x),
        dueH: x.dueH,
        status: x.status === 'settled' ? 'Settled' : x.status === 'disputed' ? 'Disputed' : 'Pending',
        billTo: WATCH_BY_ID[x.shipment]?.exporter ?? ROLES.exporter.org,
      }),
    );
    return [...live, ...fixed].sort((x, y) => x.dueH - y.dueH);
  }, [a, b, c, nowH, assignments]);
}
