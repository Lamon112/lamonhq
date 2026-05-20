"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import type { Room } from "@/lib/rooms";
import type {
  OutreachRow,
  OutreachStats,
  OutreachArchiveRow,
  ClientRow,
  ClientsStats,
  LeadRow,
  LeadsStats,
  DiscoveryStats,
  DealsStats,
  ContentPostRow,
  ChannelStatsView,
  RevenueHealth,
  CompetitorRow,
  CompetitorUpdateRow,
  CompetitorStats,
  TaskRow,
  TasksStats,
  WeeklyReportRow,
  ReportsStats,
} from "@/lib/queries";
import { OutreachActionLab } from "./rooms/OutreachActionLab";
import { SentArchivePanel } from "./rooms/SentArchivePanel";
import { ClientsPanel } from "./rooms/ClientsPanel";
import { LeadScorerPanel } from "./rooms/LeadScorerPanel";
import { DiscoveryPanel } from "./rooms/DiscoveryPanel";
import { ClosingPanel } from "./rooms/ClosingPanel";
import { RevenueEnginePanel } from "./rooms/RevenueEnginePanel";
import { HolmesBureauPanel } from "./rooms/HolmesBureauPanel";
import { CompetitorPanel } from "./rooms/CompetitorPanel";
import { CalendarPanel } from "./rooms/CalendarPanel";
import { ReportsPanel } from "./rooms/ReportsPanel";
import { BriefPanel } from "./rooms/BriefPanel";
import { StrategPanel } from "./rooms/StrategPanel";
import { BrandPulsePanel } from "./rooms/BrandPulsePanel";
import { RivaOpsPanel } from "./rooms/RivaOpsPanel";
import { AuditLabPanel } from "./rooms/AuditLabPanel";
import { SkoolOpsPanel } from "./rooms/SkoolOpsPanel";
import { NicheHunterPanel } from "./rooms/NicheHunterPanel";
import { ScriptLabPanel } from "./rooms/ScriptLabPanel";
import { CoachLabPanel } from "./rooms/CoachLabPanel";
import { ClinicCallerPanel } from "./rooms/ClinicCallerPanel";
import { LinkedInLabPanel } from "./rooms/LinkedInLabPanel";
import { OwnerRadarPanel } from "./rooms/OwnerRadarPanel";
import type { InboundMessage } from "@/app/actions/inbound";

export interface RoomData {
  outreach: {
    list: OutreachRow[];
    stats: OutreachStats;
    /** Lead IDs that have already been touched (any outreach row exists). */
    sentLeadIds: string[];
    /** Full archive for the Sent Archive room. */
    archive: OutreachArchiveRow[];
  };
  clients: { list: ClientRow[]; stats: ClientsStats };
  leads: { list: LeadRow[]; stats: LeadsStats };
  discovery: { stats: DiscoveryStats };
  deals: { stats: DealsStats };
  content: { list: ContentPostRow[] };
  revenue: {
    health: RevenueHealth;
    youtube: ChannelStatsView;
    tiktok: Array<{ handle: string; view: ChannelStatsView }>;
  };
  competitor: {
    list: CompetitorRow[];
    updates: CompetitorUpdateRow[];
    stats: CompetitorStats;
  };
  tasks: { list: TaskRow[]; stats: TasksStats };
  reports: {
    list: WeeklyReportRow[];
    stats: ReportsStats;
    weekStart: string;
  };
  /** Auto-triaged inbound replies for the Strateg room. */
  inbound: InboundMessage[];
}

interface RoomModalProps {
  room: Room | null;
  data: RoomData;
  onClose: () => void;
  onSendAnimation?: () => void;
  onWonAnimation?: () => void;
}

export function RoomModal({
  room,
  data,
  onClose,
  onSendAnimation,
  onWonAnimation,
}: RoomModalProps) {
  return (
    <AnimatePresence>
      {room && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.94, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 10, opacity: 0 }}
            transition={{ type: "spring", damping: 22, stiffness: 260 }}
            onClick={(e) => e.stopPropagation()}
            className="scrollbar-thin relative max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-gold/30 bg-bg-elevated p-6 shadow-2xl"
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-md border border-border bg-bg-elevated text-text-dim transition-colors hover:border-gold/50 hover:text-text"
              aria-label="Zatvori"
            >
              <X size={16} />
            </button>

            <div className="mb-5 flex items-start gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-gold/40 bg-gold/10 text-3xl">
                {room.emoji}
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-text-muted">
                  Room · Floor {room.floor}
                </div>
                <h2 className="text-2xl font-semibold text-text">
                  {room.name}
                </h2>
                <p className="text-sm text-text-dim">{room.tagline}</p>
              </div>
            </div>

            <RoomBody
              room={room}
              data={data}
              onSendAnimation={onSendAnimation}
              onWonAnimation={onWonAnimation}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function RoomBody({
  room,
  data,
  onWonAnimation,
}: {
  room: Room;
  data: RoomData;
  onSendAnimation?: () => void;
  onWonAnimation?: () => void;
}) {
  switch (room.id) {
    case "outreach":
      return (
        <OutreachActionLab
          initialList={data.leads.list}
          sentLeadIds={data.outreach.sentLeadIds}
        />
      );
    case "sent_archive":
      return <SentArchivePanel rows={data.outreach.archive} />;
    case "clients":
      return (
        <ClientsPanel
          initialList={data.clients.list}
          initialStats={data.clients.stats}
        />
      );
    case "lead_scorer":
      return (
        <LeadScorerPanel
          initialList={data.leads.list}
          initialStats={data.leads.stats}
        />
      );
    case "discovery":
      return (
        <DiscoveryPanel
          initialList={data.leads.list}
          initialStats={data.discovery.stats}
        />
      );
    case "closing":
      return (
        <ClosingPanel
          initialList={data.leads.list}
          initialStats={data.deals.stats}
          onWonAnimation={onWonAnimation}
        />
      );
    case "holmes":
      return <HolmesBureauPanel initialLeads={data.leads.list} />;
    case "audit":
      return <AuditLabPanel initialLeads={data.leads.list} />;
    case "skool_ops":
      return <SkoolOpsPanel />;
    case "niche_hunter":
      return <NicheHunterPanel />;
    case "script_lab":
      return <ScriptLabPanel />;
    case "coach_lab":
      return <CoachLabPanel />;
    case "clinic_caller":
      return <ClinicCallerPanel />;
    case "linkedin_lab":
      return <LinkedInLabPanel />;
    case "owner_radar":
      return <OwnerRadarPanel />;
    case "strateg":
      return <StrategPanel initialInbound={data.inbound} />;
    case "brand_pulse":
      return <BrandPulsePanel initialClients={data.clients.list} />;
    case "riva_ops":
      return <RivaOpsPanel initialClients={data.clients.list} />;
    case "analytics":
      return (
        <RevenueEnginePanel
          initialHealth={data.revenue.health}
          initialYoutube={data.revenue.youtube}
          initialTiktok={data.revenue.tiktok}
        />
      );
    case "competitor":
      return (
        <CompetitorPanel
          initialList={data.competitor.list}
          initialUpdates={data.competitor.updates}
          initialStats={data.competitor.stats}
        />
      );
    case "calendar":
      return (
        <CalendarPanel
          initialList={data.tasks.list}
          initialStats={data.tasks.stats}
          clients={data.clients.list}
          leads={data.leads.list}
        />
      );
    case "brief":
      return <BriefPanel initialList={data.leads.list} />;
    case "reports":
      return (
        <ReportsPanel
          initialReports={data.reports.list}
          initialStats={data.reports.stats}
          clients={data.clients.list}
          contentPosts={data.content.list}
          outreach={data.outreach.list}
          weekStart={data.reports.weekStart}
        />
      );
    default:
      return (
        <div className="mt-6 rounded-lg border border-dashed border-border bg-bg-card/60 p-6 text-center">
          <p className="text-sm text-text-dim">
            Soba dolazi uskoro — gradimo room-by-room.
          </p>
        </div>
      );
  }
}
