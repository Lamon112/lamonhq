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
import { RivaQAPanel } from "./rooms/RivaQAPanel";
import { CommandCenterPanel } from "./rooms/CommandCenterPanel";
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <motion.div
            initial={{ scale: 0.94, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 10, opacity: 0 }}
            transition={{ type: "spring", damping: 22, stiffness: 260 }}
            onClick={(e) => e.stopPropagation()}
            className="scrollbar-thin relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-gold/30 bg-bg-elevated p-4 shadow-2xl sm:max-h-[88vh] sm:rounded-2xl sm:p-6"
          >
            <button
              onClick={onClose}
              className="sticky right-0 top-0 z-20 -mr-1 -mt-1 ml-auto flex h-9 w-9 items-center justify-center rounded-md border border-border bg-bg-elevated/90 text-text-dim backdrop-blur transition-colors hover:border-gold/50 hover:text-text sm:absolute sm:right-4 sm:top-4 sm:-mr-0 sm:-mt-0 sm:h-8 sm:w-8"
              aria-label="Zatvori"
            >
              <X size={18} />
            </button>

            <div className="-mt-9 mb-5 flex items-start gap-3 sm:-mt-0 sm:gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-gold/40 bg-gold/10 text-2xl sm:h-14 sm:w-14 sm:text-3xl">
                {room.emoji}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-[0.2em] text-text-muted">
                  Room · Floor {room.floor}
                </div>
                <h2 className="text-xl font-semibold text-text sm:text-2xl">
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
    case "command_center":
      return <CommandCenterPanel />;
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
    case "riva_qa":
      return <RivaQAPanel />;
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
