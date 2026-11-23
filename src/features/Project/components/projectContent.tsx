import { MDXRemote } from "next-mdx-remote/rsc";
import type {ComponentProps} from "react";

type ProjectContentProps = {
    content: string;
};

// MDX 안에서 사용되는 HTML 태그들에 자동으로 디자인을 입혀주는 설정입니다. 👇
const mdxComponents = {
    iframe: (props: ComponentProps<'iframe'>) => (
        <div className="relative w-full aspect-video my-12 rounded-2xl overflow-hidden shadow-2xl border border-white/5">
            <iframe 
                {...props} 
                className="absolute top-0 left-0 w-full h-full" 
            />
        </div>
    ),
};

export default function ProjectContent({ content }: ProjectContentProps) {
    return (
        <>
            <p className="text-base md:text-lg text-white/50 font-semibold mb-4">프로젝트 설명</p>
            <section className="prose prose-invert lg:prose-lg max-w-none">
                <MDXRemote source={content} components={mdxComponents} />
            </section>
        </>
    )
}