import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Coffee, GraduationCap, House, IdCard, MapPin, MessageSquare, ThumbsUp, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { relativeDate } from "@/lib/community";
import { statuses, topics } from "@/lib/catalog";
import type { Question, Status, University } from "@/lib/data";

const topicIcons = { passport: IdCard, house: House, cap: GraduationCap, wallet: Wallet, coffee: Coffee, map: MapPin };

export function PageHeading({ title, description, back, children }: { title: string; description?: string; back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <div className="page-heading">
      {back && <Link className="back-link" href={back.href}><ArrowLeft size={15} />{back.label}</Link>}
      <div className="section-head">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function SectionHeading({ title, description, href, action }: { title: string; description?: string; href?: string; action?: string }) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {href && action && <Link className="text-link" href={href}>{action} <ArrowRight size={16} aria-hidden="true" /></Link>}
    </div>
  );
}

export function Empty({ title, description, href, action, compact = false }: { title: string; description?: string; href?: string; action?: string; compact?: boolean }) {
  return (
    <div className={compact ? "empty compact" : "empty"}>
      <span className="empty-icon"><MessageSquare size={20} aria-hidden="true" /></span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {href && action && <Link href={href} className={buttonVariants({ variant: "outline", size: "sm" })}>{action}<ArrowRight size={14} aria-hidden="true" /></Link>}
    </div>
  );
}

export function StatusPill({ status }: { status: Status }) {
  return <span className={"status-pill " + statuses[status].dot}><span />{statuses[status].title}</span>;
}

export function TopicShortcuts() {
  return (
    <div className="topic-grid">
      {topics.map(({ slug, name, description, icon, tone }) => {
        const Icon = topicIcons[icon];
        return (
          <Link className="topic-card card" key={slug} href={"/board?topic=" + slug}>
            <div className="topic-card-top">
              <span className={"tile-icon " + tone}><Icon size={21} strokeWidth={1.85} aria-hidden="true" /></span>
              <ArrowUpRight className="topic-arrow" size={16} aria-hidden="true" />
            </div>
            <span className="topic-name">{name}</span>
            <span className="topic-description">{description}</span>
          </Link>
        );
      })}
    </div>
  );
}

export function QuestionCard({ question, universities = [], matched = false }: { question: Question; universities?: University[]; matched?: boolean }) {
  const campus = universities.find((entry) => entry.id === question.university_id);
  const topicName = topics.find((topic) => topic.slug === question.primary_topic)?.name ?? question.primary_topic;
  return (
    <article className="question-card card">
      <div className="question-tags">
        <StatusPill status={question.status} />
        {question.editorial && <span className="badge">CampusRelay editorial</span>}
        {question.anonymous && <span className="badge">Anonymous · 1 day</span>}
        {matched && <span className="badge">Matched to you</span>}
      </div>
      <h3><Link href={"/q/" + question.slug}>{question.title}</Link></h3>
      <p className="question-topic">{topicName}{campus && " · " + campus.name}</p>
      <div className="question-meta">
        <time dateTime={question.created_at}>{relativeDate(question.created_at)}</time>
        <span><MessageSquare size={14} aria-hidden="true" />{question.answer_count} <span className="sr-only">answers</span></span>
        <span><ThumbsUp size={14} aria-hidden="true" />{question.helpful_count} <span className="sr-only">helpful votes</span></span>
      </div>
    </article>
  );
}

export function UniversityCard({ university }: { university: University }) {
  return (
    <Link className="university-card card" href={"/universities/" + university.slug}>
      <span className={"tile-icon " + university.tone}>{university.short}</span>
      <span className="university-name">
        {university.name}
        <small><MapPin size={13} aria-hidden="true" />{university.location}</small>
      </span>
      <ArrowUpRight size={17} className="university-arrow" aria-hidden="true" />
    </Link>
  );
}

export function ResourceCard({ resource }: { resource: { name: string; provider: string; description: string; url: string } }) {
  return (
    <a className="resource-card card" href={resource.url} target="_blank" rel="noopener noreferrer">
      <span className="tile-icon sage"><BookOpen size={19} aria-hidden="true" /></span>
      <div className="resource-card-body">
        <h3>{resource.name}</h3>
        <p className="resource-provider">{resource.provider}</p>
        <p className="resource-description">{resource.description}</p>
      </div>
      <ArrowUpRight size={17} className="university-arrow" aria-hidden="true" />
    </a>
  );
}
