import fs from 'fs';
const content = fs.readFileSync('artifacts/guardianposse-grid/src/pages/GpRtosCore.tsx', 'utf8');

const updated = content.replace(
  '<div className="grid md:grid-cols-3 gap-6 mt-10">',
  '<div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mt-10">'
).replace(
  `                <div className="mt-auto">
                  <a href="mailto:sales@guardianposse.com?subject=Controlled%20Program%20Inquiry" className="block text-center w-full py-2.5 rounded border border-border/50 text-foreground text-sm font-bold hover:bg-card/80 transition-colors" data-testid="link-contact-sales">
                    Contact Sales
                  </a>
                </div>
              </div>

            </div>`,
  `                <div className="mt-auto">
                  <a href="mailto:sales@guardianposse.com?subject=Controlled%20Program%20Inquiry" className="block text-center w-full py-2.5 rounded border border-border/50 text-foreground text-sm font-bold hover:bg-card/80 transition-colors" data-testid="link-contact-sales">
                    Contact Sales
                  </a>
                </div>
              </div>

              {/* Enterprise */}
              <div className="rounded-xl border border-border/50 bg-background p-6 flex flex-col">
                <h3 className="font-serif text-xl font-medium text-foreground mb-1">Enterprise</h3>
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-6 font-bold">Scoped Annual Agreement</p>
                <div className="text-3xl font-bold text-foreground mb-6">Custom</div>
                <ul className="space-y-3 text-[13px] text-muted-foreground flex-1 mb-8">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Unlimited host entitlements</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Custom feature integration</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Dedicated support SLA</span>
                  </li>
                </ul>
                <div className="mt-auto">
                  <a href="mailto:sales@guardianposse.com?subject=Enterprise%20Program%20Inquiry" className="block text-center w-full py-2.5 rounded border border-border/50 text-foreground text-sm font-bold hover:bg-card/80 transition-colors" data-testid="link-contact-enterprise">
                    Contact Sales
                  </a>
                </div>
              </div>

            </div>`
);

fs.writeFileSync('artifacts/guardianposse-grid/src/pages/GpRtosCore.tsx', updated);
