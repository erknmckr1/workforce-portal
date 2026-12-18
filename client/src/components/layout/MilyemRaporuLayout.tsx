import React, { useMemo, useState } from "react";
import { Outlet } from "react-router-dom";
import { FlaskConical } from "lucide-react";
import TerminalHeader from "./TerminalHeader";

export interface MilyemLayoutOutletContext {
  setHeaderRightContent: React.Dispatch<React.SetStateAction<React.ReactNode>>;
}

export default function MilyemRaporuLayout() {
  const [headerRightContent, setHeaderRightContent] =
    useState<React.ReactNode>(null);

  const outletContext = useMemo<MilyemLayoutOutletContext>(
    () => ({ setHeaderRightContent }),
    []
  );

  return (
    <div className="flex flex-col h-screen w-screen min-w-full bg-background overflow-hidden relative">
      <TerminalHeader
        title="Atölye Günlük Milyem Kontrolü"
        badgeText="FR.KL.76 · MB51 + ZLABR"
        icon={<FlaskConical size={16} />}
        accentColor="amber"
        backUrl="/reports"
        backLabel="Raporlar Merkezi"
        showKioskButton={false}
        rightContent={headerRightContent}
      />

      <main className="flex-1 overflow-hidden bg-muted/20 p-2 sm:p-3 w-full min-w-full">
        <div className="w-full min-w-full h-full">
          <Outlet context={outletContext} />
        </div>
      </main>
    </div>
  );
}
