import { useState } from 'react';
import type { OrderTeam } from '../../hooks/use-order-team';
import { SAMPLE_KIT } from '../../lib/team-kit';
import type { TeamKit } from '../../lib/team-kit';
import type { Player } from '../../lib/team-list';
import TeamListEditor from '../orders/TeamListEditor';

export interface KitChoicesProps {
    /** The name and number already on the back, if any. */
    kit: TeamKit | null;
    onAddTeamKit: (kit: TeamKit) => void;
    /** The team lists of the order being designed for. Null when there is no order form to return to. */
    team: OrderTeam | null;
    onTeam: (players: Player[] | null) => void;
    /** The row of the player on the shirt now. */
    shownRow: number | null;
    onShowRow: (row: number) => void;
}

const KIT_FONTS = ['Bebas Neue', 'Oswald', 'Montserrat', 'Poppins'] as const;

const field =
    'w-full rounded-md border border-input bg-background px-2.5 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/25';

export default function KitChoices(props: KitChoicesProps) {
    const { team, onTeam } = props;
    // Kept so that looking at the other choice and coming back does not lose a typed list.
    const [setAside, setSetAside] = useState<Record<number, Player[]>>({});
    const listed = team !== null && team.players !== null;

    return (
        <div className="flex flex-col gap-3">
            <h2 className="text-base font-bold text-foreground">
                Name and number{' '}
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                    Goes on the back, centred.
                </span>
            </h2>

            {team && team.lines.length > 1 && (
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Product
                    <select
                        className={field}
                        value={team.line}
                        onChange={(event) =>
                            team.setLine(Number(event.target.value))
                        }
                    >
                        {team.lines.map((line, index) => (
                            <option key={index} value={index}>
                                {line.name}
                            </option>
                        ))}
                    </select>
                </label>
            )}

            {team && (
                <div
                    role="group"
                    aria-label="Who the shirts are for"
                    className="flex rounded-lg border border-border bg-secondary p-0.5"
                >
                    {(
                        [
                            [false, 'Same on every shirt'],
                            [true, 'Team list'],
                        ] as const
                    ).map(([list, label]) => (
                        <button
                            key={label}
                            type="button"
                            aria-pressed={listed === list}
                            onClick={() => {
                                if (listed === list) {
                                    return;
                                }

                                if (!list) {
                                    setSetAside({
                                        ...setAside,
                                        [team.line]: team.players ?? [],
                                    });
                                }

                                onTeam(
                                    list ? (setAside[team.line] ?? []) : null,
                                );
                            }}
                            className={`min-h-11 flex-1 rounded-md px-3 text-sm font-semibold ${listed === list ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-foreground/10'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            )}

            {listed ? (
                <TeamChoices {...props} team={team} />
            ) : (
                <OneKit {...props} />
            )}
        </div>
    );
}

function Lettering({
    font,
    onFont,
}: {
    font: string;
    onFont: (font: string) => void;
}) {
    // A font picked under Fine-tune stays in the list, so the box never shows a different one.
    const fonts = [...new Set<string>([...KIT_FONTS, font])];

    return (
        <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            Lettering
            <select
                className={field}
                value={font}
                onChange={(event) => onFont(event.target.value)}
            >
                {fonts.map((item) => (
                    <option key={item} value={item}>
                        {item}
                    </option>
                ))}
            </select>
        </label>
    );
}

/** One row per player. The lettering on the back is only the pattern each player's own is made from. */
function TeamChoices({
    kit,
    onAddTeamKit,
    team,
    onTeam,
    shownRow,
    onShowRow,
}: KitChoicesProps & { team: OrderTeam }) {
    return (
        <>
            <p className="text-xs text-muted-foreground">
                One row for each shirt. Tap a player to see their shirt. The
                sizes and the price on your order are counted from this list.
            </p>
            <TeamListEditor
                // Each product has its own list, with its own messages.
                key={team.line}
                players={team.players ?? []}
                codes={team.codes}
                onChange={onTeam}
                onPreview={onShowRow}
                previewing={shownRow}
            />
            <Lettering
                font={(kit ?? SAMPLE_KIT).fontFamily}
                onFont={(fontFamily) =>
                    onAddTeamKit({ ...(kit ?? SAMPLE_KIT), fontFamily })
                }
            />
            {kit && !(kit.name && kit.number) && (
                <p className="rounded-md border border-border bg-muted px-3 py-2.5 text-sm text-foreground">
                    Only the {kit.name ? 'name' : 'number'} is on the back, so
                    the {kit.name ? 'numbers' : 'names'} will not be printed.{' '}
                    <button
                        type="button"
                        onClick={() =>
                            onAddTeamKit({
                                name: kit.name || SAMPLE_KIT.name,
                                number: kit.number || SAMPLE_KIT.number,
                                fontFamily: kit.fontFamily,
                            })
                        }
                        className="font-semibold underline"
                    >
                        Print both
                    </button>
                </p>
            )}
        </>
    );
}

function OneKit({ kit: worn, onAddTeamKit }: KitChoicesProps) {
    const [kit, setKit] = useState<TeamKit>(
        () => worn ?? { name: '', number: '10', fontFamily: 'Bebas Neue' },
    );

    return (
        <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
                event.preventDefault();
                onAddTeamKit(kit);
            }}
        >
            <div className="grid gap-2 sm:grid-cols-[1fr_96px_160px_auto]">
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Name
                    <input
                        className={field}
                        value={kit.name}
                        maxLength={16}
                        placeholder="Surname"
                        onChange={(event) =>
                            setKit({ ...kit, name: event.target.value })
                        }
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                    Number
                    <input
                        className={field}
                        value={kit.number}
                        maxLength={3}
                        inputMode="numeric"
                        onChange={(event) =>
                            setKit({ ...kit, number: event.target.value })
                        }
                    />
                </label>
                <Lettering
                    font={kit.fontFamily}
                    onFont={(fontFamily) => setKit({ ...kit, fontFamily })}
                />
                <button
                    type="submit"
                    className="self-end rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:brightness-110"
                >
                    {worn ? 'Update the back' : 'Add to back'}
                </button>
            </div>
        </form>
    );
}
