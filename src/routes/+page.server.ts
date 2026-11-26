import { asset, resolve } from '$app/paths';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
    const origin = process.env.ORIGIN;
    if (!origin?.startsWith('https://') || !URL.canParse(origin)) return { canonical: null, socialImage: null };
    const publicUrl = new URL(origin).origin;
    return {
        canonical: new URL(resolve('/'), publicUrl).href,
        socialImage: new URL(asset('assets/images/logo-main-reference.png'), publicUrl).href
    };
};
