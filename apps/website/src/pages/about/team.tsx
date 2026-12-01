import { type NextPage } from "next";
import Image from "next/image";
import { useState } from "react";

import staff, { departments } from "@/data/staff";

import { classes } from "@/utils/classes";
import { typeSafeObjectKeys } from "@/utils/helpers";

import Heading from "@/components/content/Heading";
import Link from "@/components/content/Link";
import { MayaText } from "@/components/content/Maya";
import Meta from "@/components/content/Meta";
import Modal from "@/components/content/Modal";
import People, { type Person, PersonImage } from "@/components/content/People";
import Section from "@/components/content/Section";
import SubNav from "@/components/content/SubNav";

import IconArrowRight from "@/icons/IconArrowRight";
import IconTwitch from "@/icons/IconTwitch";

import leafLeftImage1 from "@/assets/floral/leaf-left-1.png";
import leafLeftImage2 from "@/assets/floral/leaf-left-2.png";
import leafLeftImage3 from "@/assets/floral/leaf-left-3.png";
import leafRightImage2 from "@/assets/floral/leaf-right-2.png";
import ellieArmstrongImage from "@/assets/people/ellie-armstrong.png";
import joeSiegristImage from "@/assets/people/joe-siegrist.jpg";
import joelPierreImage from "@/assets/people/joel-pierre.jpg";
import mayaHigaImage from "@/assets/people/maya-higa.jpg";
import micheleRaffinImage from "@/assets/people/michele-raffin.png";
import nickElectricianImage from "@/assets/people/nick-electrician.png";
import sebastianEcheverriImage from "@/assets/people/sebastian-echeverri.png";

type Department = keyof typeof departments;

const departmentKeys = typeSafeObjectKeys(departments).filter(
  (key) =>
    departments[key] !== null &&
    Object.values(staff).some((member) => member.department === key),
);

const Pronouns = ({ pronouns }: { pronouns?: string }) =>
  pronouns && (
    <>
      {" "}
      <span className="font-sans text-lg font-normal whitespace-nowrap text-gray-500">
        ({pronouns})
      </span>
    </>
  );

const DepartmentLabel = ({
  department,
}: {
  department: keyof typeof departments;
}) =>
  departments[department] !== null && (
    <p className="font-sans text-base text-alveus-green-600 uppercase">
      {departments[department]}
    </p>
  );

interface Member {
  name: string;
  title: string;
}

const team: Record<string, Member> = {
  jeff: {
    name: "Jeff (@YungJeff)",
    title: "Social Media Manager",
  },
  dion: {
    name: "Dion (@Dionysus1911)",
    title: "Lead Artist",
  },
  paul: {
    name: "Paul (@pjeweb)",
    title: "Open-Source Developer",
  },
  matt: {
    name: "Matt (@MattIPv4)",
    title: "Open-Source Developer",
  },
  james: {
    name: "James (@strangecyan)",
    title: "Open-Source Developer",
  },
};

const advisors: Record<string, Person> = {
  michele: {
    image: micheleRaffinImage,
    name: "Michele Raffin",
    title: "Advisory Board Member",
    description: (
      <>
        <p>
          Michele Raffin is president of Pandemonium Aviaries, a conservation
          organization dedicated to saving birds. A former high-tech executive,
          Raffin began taking in abandoned and discarded birds fifteen years
          ago, housing them in her backyard a half hour south of San Francisco.
          Raffin is a dedicated avian advocate and a passionate observer of
          birdlife. A certified aviculturist and regular consultant to zoos and
          breeders, Raffin has spoken at the TEDx conference, is the
          conservation columnist for the Avicultural Society of America&apos;s
          Avicultural Bulletin, and has served as co-chair of a large humane
          society and on the board of a companion bird rescue organization.
        </p>
      </>
    ),
  },
  ellie: {
    image: ellieArmstrongImage,
    name: "Ellie Armstrong",
    title: "Advisory Board Member",
    description: (
      <>
        <p>
          Ellie received her PhD from Stanford University in the Biology
          Department in 2021 where she used genomics to study big cats and built
          tools to assist in tracking and identifying illegally traded animals
          and animal products. She is now a post-doctoral fellow with the
          Washington Research Foundation at Washington State University, where
          she has expanded this work to grizzly bears and other Pacific
          Northwest fauna.
        </p>
        <p>
          Previously, Ellie attended the University of California at Berkeley,
          where she received her B.S. in Molecular Environmental Biology, and
          subsequently obtained a M.S. from the University of Hawaii, Hilo.
        </p>
        <p>
          In addition to her work in genetics, Ellie is also a board member and
          science advisor for Tigers in America and is passionate about working
          to end unregulated captive breeding in the United States.
        </p>
        <p>
          In her spare time, Ellie loves to hang out with her dogs, run, play
          video games, and watch Twitch! She&apos;s thrilled to support Alveus
          as they grow.
        </p>
      </>
    ),
  },
  sebastian: {
    image: sebastianEcheverriImage,
    name: "Sebastian Echeverri",
    title: "Advisory Board Member",
    description: (
      <>
        <p>
          Sebastian is a spider scientist, wildlife photographer, and educator
          who loves introducing people to wonderfully weird animals. He&apos;s
          been featured on podcasts, news, and TV, including Ologies, NPR, and
          Disney+. Sebastian studies the evolutionary relationship between
          animals&apos; eyes, their environment, and how they use color, shape,
          and movement to talk with each other. For his PhD, he studied why and
          how jumping spiders get their audience&apos;s attention when
          performing their spectacular courtship dances. Currently, he is
          researching the evolution of eye size across tarantulas. To learn more
          about his work, visit{" "}
          <Link href="https://www.spiderdaynightlive.com" external>
            www.spiderdaynightlive.com
          </Link>
          . Sebastian advises Alveus on the care and behavior of the
          sanctuary&apos;s arthropod ambassadors.
        </p>
      </>
    ),
  },
  nick: {
    image: nickElectricianImage,
    name: "Nick",
    title: "Advisory Board Member",
    description: (
      <>
        <p>
          Nick has been a master electrician since 1996, he is also part owner
          in a wildlife technology company called Window to Wildlife. He has
          been advising and helping build Alveus&apos; power, internet and cam
          infrastructure since the beginning. Nick donates a lot of his time and
          skills and we are excited to have him on the advisory board.
        </p>
      </>
    ),
  },
};

const directors: Record<string, Person> = {
  maya: {
    image: mayaHigaImage,
    name: "Maya Higa",
    title: "Board Member",
    description: <MayaText />,
  },
  joe: {
    image: joeSiegristImage,
    name: "Joe Siegrist",
    title: "Board Member",
    description: (
      <>
        <p>
          Joe Siegrist resides in Erie, Pennsylvania and is the President of the
          Purple Martin Conservation Association. He has previously conducted
          avian research for the University of Illinois and the Illinois Natural
          History Survey studying Acadian Flycatchers, Northern Bobwhite, and
          Neotropical Migrants in general. In addition to conservation research,
          he has also worked as an educator teaching high school science, a
          zookeeper, a naturalist, and a stay-at-home parent. Joe also serves on
          the board of the North American Bluebird Society and as the board
          chairman of the Erie Bird Observatory.
        </p>
      </>
    ),
  },
  joel: {
    image: joelPierreImage,
    name: "Joel Pierre",
    title: "Board Member",
    description: (
      <>
        <p>
          Joel Pierre resides in Canada and is a Senior Financial Consultant.
          Joel combines his love for Finance and Technology to help build and
          develop systems for rapid growth. Previously Financial Controller at
          Sealion Cargo Inc., Joel demonstrates leadership critical to the
          success of any organization. Graduate of the University of Toronto
          with a Specialist in Philosophy, Joel is perfectly aligned with
          Alveus&apos; core values to educate the world about animals in a new
          and innovative way.
        </p>
      </>
    ),
  },
};

const sectionLinks = [
  { name: "Staff", href: "#staff" },
  { name: "Advisory Board", href: "#advisory-board" },
  { name: "Board of Directors", href: "#board-of-directors" },
];

const AboutTeamPage: NextPage = () => {
  const [department, setDepartment] = useState<Department>();
  const [open, setOpen] = useState<string>();
  const person = open ? staff[open] : undefined;

  return (
    <>
      <Meta
        title="Alveus Team"
        description="Learn more about the Alveus staff, advisory board, and board of directors."
      >
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Alveus Sanctuary Staff"
          href="/feeds/staff.xml"
        />
      </Meta>

      {/* Nav background */}
      <div className="-mt-40 hidden h-40 bg-alveus-green-900 lg:block" />

      <Section dark className="py-8">
        <Heading className="my-0">Alveus Team</Heading>
      </Section>

      <SubNav links={sectionLinks} className="z-20" />

      <Section className="bg-alveus-green-100 py-16 text-center text-alveus-green-900">
        <Heading level={2} id="staff" link>
          Alveus Staff
        </Heading>
        <p className="mx-auto max-w-2/3 text-lg">
          The staff at Alveus all work at our facility in Texas, providing care
          to our animal ambassadors on a daily basis, cleaning enclosures and
          maintaining the property, and ensuring we can provide the best online
          education experience for livestream viewers.
        </p>
      </Section>

      <div className="relative">
        <Image
          src={leafLeftImage1}
          alt=""
          className="pointer-events-none absolute -top-52 -left-8 z-10 hidden h-auto w-1/2 max-w-40 -rotate-45 drop-shadow-md select-none lg:block"
        />
        <Image
          src={leafLeftImage3}
          alt=""
          className="pointer-events-none absolute -bottom-24 left-0 z-10 hidden h-auto w-1/2 max-w-48 drop-shadow-md select-none lg:block"
        />

        <Section>
          <div
            role="group"
            aria-label="Filter by department"
            className="mb-10 flex flex-wrap items-center border-b border-alveus-green-200"
          >
            {([undefined, ...departmentKeys] as const).map((key, idx) => (
              <span key={key ?? "all"} className="flex items-center">
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-px bg-alveus-green-300"
                  />
                )}
                <button
                  type="button"
                  aria-pressed={department === key}
                  onClick={() => setDepartment(key)}
                  className={classes(
                    "border-b-3 px-3 pt-3 pb-2.5 font-serif text-lg whitespace-nowrap transition-colors focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-alveus-green-700 motion-reduce:transition-none",
                    department === key
                      ? "border-alveus-green-700"
                      : "border-transparent hover:border-alveus-green-300",
                  )}
                >
                  {key ? departments[key] : "All"}{" "}
                  <span className="font-sans text-sm text-alveus-green-600">
                    (
                    {
                      Object.values(staff).filter(
                        (member) => !key || member.department === key,
                      ).length
                    }
                    )
                  </span>
                </button>
              </span>
            ))}
          </div>

          <ul className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(staff)
              .filter(
                ([, member]) => !department || member.department === department,
              )
              .map(([key, member]) => (
                <li
                  key={key}
                  id={key}
                  className="group row-span-4 mx-auto grid w-full max-w-xs scroll-mt-4 grid-rows-subgrid gap-0"
                  tabIndex={-1}
                >
                  <PersonImage image={member.image} />

                  <div className="pt-4">
                    <Heading level={3} className="my-0 text-3xl">
                      {member.name}
                      <Pronouns pronouns={member.pronouns} />
                    </Heading>
                    <Heading level={4} className="my-1 text-xl text-pretty">
                      {member.title}
                    </Heading>
                    <DepartmentLabel department={member.department} />
                  </div>

                  <div className="flex flex-col">
                    {member.twitch && (
                      <Link
                        href={`https://twitch.tv/${member.twitch}`}
                        external
                        className="mt-3 inline-flex items-center gap-1 self-start"
                      >
                        <IconTwitch className="size-4" />@{member.twitch}
                      </Link>
                    )}

                    <div className="mt-3 line-clamp-4 text-gray-500">
                      {member.description}
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setOpen(key)}
                    className="inline-flex items-center gap-1 justify-self-start pt-3 text-red-600 underline transition-colors hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-alveus-green-700"
                  >
                    Read full bio
                    <span className="sr-only"> of {member.name}</span>
                    <IconArrowRight className="size-4" />
                  </button>
                </li>
              ))}
          </ul>

          <Modal
            open={!!person}
            onClose={() => setOpen(undefined)}
            title={person && <span className="sr-only">{person.name}</span>}
          >
            {person && (
              <>
                <div className="flex flex-col gap-6 sm:flex-row">
                  <div className="w-40 shrink-0 sm:w-48">
                    <PersonImage image={person.image} />
                  </div>
                  <div>
                    <Heading level={3} className="my-0 text-3xl">
                      {person.name}
                      <Pronouns pronouns={person.pronouns} />
                    </Heading>
                    <Heading level={4} className="my-1 text-xl text-pretty">
                      {person.title}
                    </Heading>
                    <DepartmentLabel department={person.department} />
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-4 text-gray-500">
                  {person.description}
                  {person.twitch && (
                    <p>
                      You&apos;ll see {person.name.split(" ")[0]} in chat as{" "}
                      <Link
                        href={`https://twitch.tv/${person.twitch}`}
                        external
                      >
                        @{person.twitch}
                      </Link>
                      {person.twitchSharedWith &&
                        `, sharing the same account with ${person.twitchSharedWith}.`}
                    </p>
                  )}
                </div>
              </>
            )}
          </Modal>

          <p className="mt-8 mb-4 border-t-2 border-alveus-green-300/25 px-4 pt-8 text-lg">
            The Alveus team is more than just our on-site staff. We have a
            number of folks who help us out remotely with a variety of tasks,
            from social media management to development.
          </p>

          <div className="flex scroll-mt-4 flex-wrap" id="team">
            {Object.entries(team).map(([key, person], _, arr) => (
              <div
                key={key}
                className={classes(
                  "w-full p-4 sm:w-1/2",
                  arr.length === 4 ? "lg:w-1/4" : "lg:w-1/3",
                )}
              >
                <p className="text-lg font-semibold">{person.name}</p>
                <p>{person.title}</p>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <Section className="bg-alveus-green-100 py-16 text-center text-alveus-green-900">
        <Heading level={2} id="advisory-board" link>
          Alveus Advisory Board
        </Heading>
        <p className="mx-auto max-w-2/3 text-lg">
          The Alveus advisory board consists of experts in various fields who
          provide guidance and advice to the Alveus team.
        </p>
      </Section>

      <div className="relative">
        <Image
          src={leafLeftImage2}
          alt=""
          className="pointer-events-none absolute right-0 -bottom-20 z-10 hidden h-auto w-1/2 max-w-48 -scale-x-100 drop-shadow-md select-none lg:block"
        />
        <Section>
          <People people={advisors} />
        </Section>
      </div>

      <Section className="bg-alveus-green-100 py-16 text-center text-alveus-green-900">
        <Heading level={2} id="board-of-directors" link>
          Alveus Board of Directors
        </Heading>
        <p className="mx-auto max-w-2/3 text-lg">
          The Alveus Board of Directors supports and oversees the mission of
          Alveus Sanctuary, ensuring we stay true to our values and goals.
        </p>
      </Section>

      <div className="relative">
        <Image
          src={leafRightImage2}
          alt=""
          className="pointer-events-none absolute right-0 -bottom-52 z-10 hidden h-auto w-1/2 max-w-40 drop-shadow-md select-none lg:block 2xl:-bottom-64 2xl:max-w-48"
        />
        <Section>
          <People people={directors} />
        </Section>
      </div>
    </>
  );
};

export default AboutTeamPage;
