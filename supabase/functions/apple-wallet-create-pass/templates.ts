// Colours and field layout of the Apple templates chosen in the Loyalty Studio
// (mirrors APPLE_WALLET_TEMPLATES in src/components/loyalty/walletTemplates.ts).
export type AppleField = 'accountName' | 'accountId' | 'points' | 'visits' | 'reward' | 'tier' | 'establishment' | 'offer';
export type AppleTemplate = {
  background: string; foreground: string; label: string;
  fields: { header: AppleField[]; primary: AppleField[]; secondary: AppleField[]; auxiliary: AppleField[]; back: AppleField[] };
};
export const TEMPLATES: Record<string, AppleTemplate> = {
  'apple-theme-signature': {"background":"#2B1A12","foreground":"#FFFFFF","label":"#D9A066","fields":{"header":["accountId"],"primary":["points"],"secondary":["accountName","reward"],"auxiliary":["tier"],"back":["establishment","reward","accountId"]}},
  'apple-theme-terracotta': {"background":"#A8492A","foreground":"#FFFFFF","label":"#FFE3C7","fields":{"header":["visits"],"primary":["reward"],"secondary":["accountName","points"],"auxiliary":["accountId"],"back":["establishment","visits","reward"]}},
  'apple-theme-bordeaux': {"background":"#5A1622","foreground":"#FFFFFF","label":"#F2C46D","fields":{"header":["tier"],"primary":["points"],"secondary":["accountName","reward"],"auxiliary":["accountId"],"back":["establishment","tier","reward"]}},
  'apple-theme-fournil': {"background":"#F3E2C3","foreground":"#3B2410","label":"#9A5B1E","fields":{"header":["visits"],"primary":["reward"],"secondary":["accountName","points"],"auxiliary":["accountId"],"back":["establishment","visits","reward"]}},
  'apple-theme-ivoire': {"background":"#F6F1E7","foreground":"#1F1F1F","label":"#A9864E","fields":{"header":["points"],"primary":["reward"],"secondary":["accountName","visits"],"auxiliary":["accountId"],"back":["establishment","reward","points"]}},
  'apple-theme-poudre': {"background":"#EBC9CC","foreground":"#1F1F1F","label":"#B94E68","fields":{"header":["tier"],"primary":["accountName"],"secondary":["points","accountId"],"auxiliary":["reward"],"back":["establishment","accountId","tier"]}},
  'apple-theme-onyx': {"background":"#0B0B0C","foreground":"#FFFFFF","label":"#A1A1A6","fields":{"header":["tier"],"primary":["accountName"],"secondary":["points","visits"],"auxiliary":["accountId"],"back":["establishment","accountId","tier"]}},
  'apple-theme-or-noir': {"background":"#141110","foreground":"#FFFFFF","label":"#E8C57E","fields":{"header":["establishment"],"primary":["tier"],"secondary":["accountName","points"],"auxiliary":["accountId"],"back":["establishment","reward","accountId"]}},
  'apple-theme-atelier': {"background":"#F4F4F2","foreground":"#111111","label":"#6B6B6B","fields":{"header":["offer"],"primary":["accountName"],"secondary":["points","tier"],"auxiliary":["accountId"],"back":["establishment","offer","reward"]}},
  'apple-theme-foret': {"background":"#1E4A35","foreground":"#FFFFFF","label":"#CFE8A9","fields":{"header":["accountId"],"primary":["points"],"secondary":["accountName","reward"],"auxiliary":["visits"],"back":["establishment","reward","accountId"]}},
  'apple-theme-marche': {"background":"#0F5C3A","foreground":"#FFFFFF","label":"#FFD166","fields":{"header":["accountId"],"primary":["points"],"secondary":["offer","reward"],"auxiliary":["accountName"],"back":["establishment","accountId","offer"]}},
  'apple-theme-moutarde': {"background":"#E3A92B","foreground":"#1F1A12","label":"#5A3A0A","fields":{"header":["visits"],"primary":["reward"],"secondary":["accountName","points"],"auxiliary":["accountId"],"back":["establishment","visits","reward"]}},
  'apple-theme-lagon': {"background":"#16706F","foreground":"#FFFFFF","label":"#8BE7D8","fields":{"header":["offer"],"primary":["reward"],"secondary":["accountName","points"],"auxiliary":["visits"],"back":["establishment","offer","reward"]}},
  'apple-theme-energie': {"background":"#121417","foreground":"#FFFFFF","label":"#C6F432","fields":{"header":["tier"],"primary":["visits"],"secondary":["accountName","reward"],"auxiliary":["accountId"],"back":["establishment","visits","tier"]}},
  'apple-theme-clinique': {"background":"#EAF2FB","foreground":"#10243E","label":"#2F6FB2","fields":{"header":["accountId"],"primary":["points"],"secondary":["accountName","offer"],"auxiliary":["reward"],"back":["establishment","accountId","offer"]}},
  'apple-theme-garage': {"background":"#2E3440","foreground":"#FFFFFF","label":"#FF8A3D","fields":{"header":["accountId"],"primary":["visits"],"secondary":["accountName","reward"],"auxiliary":["points"],"back":["establishment","visits","reward"]}},
  'apple-theme-bonbon': {"background":"#6C4AB6","foreground":"#FFFFFF","label":"#FFD6F5","fields":{"header":["points"],"primary":["reward"],"secondary":["accountName","visits"],"auxiliary":["accountId"],"back":["establishment","reward","points"]}},
  'apple-theme-flora': {"background":"#DDE5D3","foreground":"#22301F","label":"#5E7B4F","fields":{"header":["tier"],"primary":["accountName"],"secondary":["points","reward"],"auxiliary":["accountId"],"back":["establishment","reward","tier"]}},
};
