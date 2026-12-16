"""One-time migration of the playable lake. Run with Unreal's Python commandlet."""
import unreal as ue

base='/Game/YaeWind'
name=base+'/L_ShrineLake'
actors=ue.get_editor_subsystem(ue.EditorActorSubsystem)
world=ue.EditorLoadingAndSavingUtils.load_map(name)
old=list(actors.get_all_level_actors())
hero,=[a for a in old if isinstance(a,ue.YaeLakeCharacter)]
def tags(a,*values):
    a.modify()
    a.set_editor_property('tags',list(dict.fromkeys([str(x) for x in a.get_editor_property('tags')]+list(values))))
def add(model,group,x,y,k=1.,solid=False):
    mesh=ue.load_asset(base+'/Breakables/SM_'+model)
    assert mesh and mesh.get_editor_property('allow_cpu_access')
    for flipped in (False,True):
        a=actors.spawn_actor_from_class(ue.StaticMeshActor,ue.Vector(x,y,0),ue.Rotator())
        a.set_actor_label(('Reflection ' if flipped else '')+group)
        a.set_folder_path('Lake/Reflections' if flipped else 'Lake/Breakables')
        c=a.get_component_by_class(ue.StaticMeshComponent)
        c.set_static_mesh(mesh)
        a.set_actor_scale3d(ue.Vector(k,k,-k if flipped else k))
        c.set_material(0,ue.load_asset(base+'/Materials/M_Lake'+('Reflection' if flipped else 'Paint')))
        c.set_collision_profile_name('BlockAll' if solid and not flipped else 'NoCollision')
        c.set_cast_shadow(False)
        tags(a,group,'WindMirror' if flipped else 'WindBreakable')

if not any('Wind_Centre' in [str(t) for t in a.get_editor_property('tags')] for a in old):
    removed=0
    for a in old:
        n=a.get_actor_label()
        if n.replace('Reflection - ','') in ('Torii and stone lanterns','Sakura islands'):
            assert actors.destroy_actor(a)
            removed+=1
        elif n.startswith('Torii pillar'): tags(a,'Wind_Arch')
        elif n.startswith('Lantern '): tags(a,'Wind_L'+n.split()[1])
        elif n.startswith('Island ') or n.startswith('Rocks '): tags(a,'Wind_Garden'+n.split()[1])
        elif n in ('Lake bed','West','East','North','South','Shore pines','Snow peaks','Sky and moving clouds','Water surface'): tags(a,'WindProtected')
    assert removed==4,removed
    add('Arch','Wind_Arch',1440,-695)
    add('RiverStones','Wind_Shore',1440,-695,1.,True)
    for i,(x,y) in enumerate([(1320,-939),(1320,-449),(941,-891),(941,-405)],1):
        add('Ishidoro','Wind_L'+str(i),x,y)
    for i,(x,y) in enumerate([(1320,-1420),(2250,1680),(-1810,1400),(-930,-1650),(3710,570),(360,2430)],1):
        add('Garden%02d'%i,'Wind_Garden'+str(i),x,y)
    add('SunWard','Wind_Centre',2110,0,1.,True)
    for i,(x,y,k) in enumerate([(2190,-295,.55),(2220,330,.64),(1190,1440,.82),(-2190,-390,.94),(-1330,-2270,.71),(3100,-1870,1.08),(-90,3700,.89)],1):
        add('SunWard','Wind_Ward'+str(i),x,y,k,True)
    for i,(x,y,k) in enumerate([(2070,191,.53),(2180,-442,.62),(1280,1210,.80),(-2280,-220,.84),(3080,-2130,.86)],1):
        add('Reef','Wind_Reef'+str(i),x,y,k,True)
hero.modify()
hero.setup_lake_assets()
hero.set_editor_property('wind_range',3800.)
hero.set_editor_property('blast_radius',620.)
hero.set_editor_property('travel_speed',2600.)
actors.set_selected_level_actors([])
ue.log_warning('WIND switches '+str([hero.get_editor_property(k) for k in ['wind_range','blast_radius','travel_speed']]))
ue.log_warning('WIND linked '+str([(a.get_actor_label(),str(a.get_editor_property('tags'))) for a in actors.get_all_level_actors() if a.get_actor_label().startswith(('Torii','Lantern','Island','Wind_Centre'))]))
assert ue.EditorLoadingAndSavingUtils.save_map(world,name)
ue.log_warning('WIND map ready '+name)